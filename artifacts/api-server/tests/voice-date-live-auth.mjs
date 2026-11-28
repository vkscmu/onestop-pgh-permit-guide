// Development-only CLI fixture, never imported by the application/server.
// Signs in one stable fictional resident through Django for 15 minutes.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { authenticatedFetch } from "./voice-date-http.mjs";

const apiDir = fileURLToPath(new URL("../", import.meta.url));
const python = "python";

function manage(...args) {
  return execFileSync(python, ["manage.py", "voice_fixture_session", ...args], {
    cwd: apiDir, encoding: "utf8", env: { ...process.env, DEBUG: "True" }, stdio: ["ignore", "pipe", "pipe"],
  });
}

export async function localVoiceFixture() {
  if (process.env.RUN_LIVE_VOICE_DATES !== "1" || process.env.RUN_LOCAL_VOICE_FIXTURE !== "1" ||
      process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1") {
    throw new Error("Local voice fixture requires explicit development-only opt-in");
  }
  let created;
  try {
    created = JSON.parse(manage("create").trim().split("\n").pop());
    const fetchImpl = authenticatedFetch(created);
    const response = await fetchImpl("http://localhost:80/api/auth/user", { signal: AbortSignal.timeout(15_000) });
    const body = await response.json();
    if (!response.ok || body.user?.id !== created.userId) {
      throw new Error("The local API did not recognize the development fixture session");
    }
    return { fetchImpl, async close() { manage("delete", created.session); } };
  } catch (error) {
    if (created) manage("delete", created.session);
    throw error;
  }
}
