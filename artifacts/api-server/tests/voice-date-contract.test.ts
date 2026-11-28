import express from "express";
import request from "supertest";
import { beforeEach, expect, it, vi } from "vitest";
import { authenticatedFetch } from "./voice-date-http.mjs";
import { checkExtraction } from "./voice-agent-date-smoke.mjs";

const { reserve, extract, proxy } = vi.hoisted(() => ({
  reserve: vi.fn(), extract: vi.fn(), proxy: vi.fn(),
}));
vi.mock("../src/lib/voice-budget", () => ({
  reserveVoice: reserve, releaseVoiceRequest: vi.fn().mockResolvedValue(undefined),
  VoiceLimitError: class extends Error { retryAfter = 1560; },
}));
vi.mock("../src/lib/voice-extraction", () => ({ extractPermitFields: extract }));
vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class { proxy = proxy; },
}));
import router from "../src/routes/voice";
import { VoiceLimitError } from "../src/lib/voice-budget";
import { PERMIT_AGENT_ID, PERMIT_TRIAGE_AGENT_ID } from "../src/lib/voice-agent";

const app = express();
app.use((req, _res, next) => {
  // Only the identity boundary is stubbed. The real voice router enforces its
  // signed-in, JSON, quota, and extraction request contracts below.
  if (req.get("Authorization") === "Bearer offline-fixture") req.user = {
    id: "local-voice-date-verifier", email: null, firstName: "Example", lastName: "Resident", profileImageUrl: null,
  };
  req.log = { warn: vi.fn() } as unknown as typeof req.log;
  next();
});
app.use("/api", router);
const adapter = async (url: string, options: RequestInit) => {
  let call = request(app).post(new URL(url).pathname);
  for (const [key, value] of new Headers(options.headers)) call = call.set(key, value);
  const response = await call.send(options.body as string);
  return new Response(JSON.stringify(response.body), { status: response.status, headers: response.headers });
};
const secured = authenticatedFetch("offline-fixture", adapter);
beforeEach(() => {
  vi.clearAllMocks();
  reserve.mockResolvedValue("reservation");
  proxy.mockResolvedValue({ ok: true, json: async () => ({ signed_url: "wss://fictional.invalid" }) });
  extract.mockResolvedValue({ transcript: "Fictional unknown dates.", answer: "Review.", changes: [] });
});

it("real voice router rejects anonymous and non-JSON session issuance", async () => {
  expect((await request(app).post("/api/intake/voice/session").send({})).status).toBe(401);
  expect((await request(app).post("/api/intake/voice/session")
    .set("Authorization", "Bearer offline-fixture").send("not-json")).status).toBe(403);
  expect(reserve).not.toHaveBeenCalled();
});

it("screening voice requires login and uses its dedicated agent with shared quotas", async () => {
  expect((await request(app).post("/api/intake/voice/triage-session").send({})).status).toBe(401);
  expect(reserve).not.toHaveBeenCalled();
  expect((await request(app).post("/api/intake/voice/triage-session")
    .set("Authorization", "Bearer offline-fixture").send({})).status).toBe(200);
  expect(reserve).toHaveBeenCalledWith("local-voice-date-verifier", "session");
  expect(PERMIT_TRIAGE_AGENT_ID).toBeTruthy();
  expect(PERMIT_TRIAGE_AGENT_ID).not.toBe(PERMIT_AGENT_ID);
  expect(proxy.mock.calls[0][1]).toContain(`agent_id=${PERMIT_TRIAGE_AGENT_ID}`);
});

it("screening voice cannot bypass cross-site or JSON checks or pilot capacity", async () => {
  const invalid = await request(app).post("/api/intake/voice/triage-session")
    .set("Authorization", "Bearer offline-fixture").set("sec-fetch-site", "cross-site").send({});
  expect(invalid.status).toBe(403);
  expect(reserve).not.toHaveBeenCalled();
  reserve.mockRejectedValue(new VoiceLimitError(1560));
  const limited = await request(app).post("/api/intake/voice/triage-session")
    .set("Authorization", "Bearer offline-fixture").send({});
  expect(limited.status).toBe(429);
  expect(limited.headers["retry-after"]).toBe("1560");
  expect(proxy).not.toHaveBeenCalled();
});

it("live runner's authenticated session and extraction requests satisfy the actual router", async () => {
  expect((await secured("http://localhost:80/api/intake/voice/session", {
    method: "POST", body: "{}",
  })).status).toBe(200);
  expect(reserve).toHaveBeenCalledWith("local-voice-date-verifier", "session");
  await checkExtraction([{ role: "user", content: "Leave both dates blank." }], {}, secured);
  expect(reserve).toHaveBeenCalledWith("local-voice-date-verifier", "extract");
  expect(extract.mock.calls[0][0].context).toEqual({});
});

it("a real router reservation refusal remains blocked, with no second issuance", async () => {
  reserve.mockRejectedValue(new VoiceLimitError(1560));
  await expect(secured("http://localhost:80/api/intake/voice/session", { method: "POST", body: "{}" }))
    .rejects.toMatchObject({ code: "VOICE_CHECK_BLOCKED", message: expect.stringContaining("1560 seconds") });
  expect(reserve).toHaveBeenCalledTimes(1);
  expect(proxy).not.toHaveBeenCalled();
});
