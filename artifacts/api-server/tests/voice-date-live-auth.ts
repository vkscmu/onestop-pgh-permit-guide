// Development-only CLI fixture, never imported by the application/server.
import { createSession, deleteSession } from "../src/lib/auth";
import { db, pool, sessionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authenticatedFetch } from "./voice-date-http.mjs";

// Stable identity deliberately shares daily quotas/reservations across all runs.
// Never generate a new identity to bypass limits or delete its voice_usage rows.
export const FIXTURE_RESIDENT = "local-voice-date-verifier";

export async function localVoiceFixture() {
  if (process.env.RUN_LIVE_VOICE_DATES !== "1" || process.env.RUN_LOCAL_VOICE_FIXTURE !== "1" ||
      process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1") {
    throw new Error("Local voice fixture requires explicit development-only opt-in");
  }
  let sid: string | undefined;
  try {
    sid = await createSession({
      user: { id: FIXTURE_RESIDENT, email: null, firstName: "Example", lastName: "Resident", profileImageUrl: null },
      access_token: "fictional-fixture-no-oidc-token",
      expires_at: Math.floor(Date.now() / 1000) + 15 * 60,
    });
    // Short-lived even if the CLI crashes before cleanup.
    await db.update(sessionsTable).set({ expire: new Date(Date.now() + 15 * 60_000) })
      .where(eq(sessionsTable.sid, sid));
    const fetchImpl = authenticatedFetch(sid);
    const response = await fetchImpl("http://localhost:80/api/auth/user", { signal: AbortSignal.timeout(15_000) });
    const body = await response.json();
    if (!response.ok || body.user?.id !== FIXTURE_RESIDENT) {
      throw new Error("The local API did not recognize the development fixture session");
    }
    const sessionId = sid;
    return {
      fetchImpl,
      async close() {
        try { await deleteSession(sessionId); }
        finally { await pool.end(); }
      },
    };
  } catch (error) {
    try { if (sid) await deleteSession(sid); }
    finally { await pool.end(); }
    throw error;
  }
}
