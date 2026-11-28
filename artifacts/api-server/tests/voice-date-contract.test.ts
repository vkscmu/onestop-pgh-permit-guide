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
