export const LIVE_ORIGIN = "http://localhost:80";
const allowed = new Set([
  `${LIVE_ORIGIN}/api/auth/user`,
  `${LIVE_ORIGIN}/api/intake/voice/session`,
  `${LIVE_ORIGIN}/api/intake/voice/extract`,
]);

/** The session cookie stays in memory and is only sent to fixed local API endpoints.
 * Never accept a caller-selected origin or follow redirects with the credential.
 * ``credential`` is ``{ cookie, csrf }`` from ``manage.py voice_fixture_session create``.
 */
export function authenticatedFetch(credential, fetchImpl = fetch) {
  return async (url, options = {}) => {
    if (!allowed.has(url)) throw new Error("Refusing to send a test credential outside the local voice API");
    const headers = new Headers(options.headers);
    headers.set("Cookie", credential.cookie);
    headers.set("X-CSRFToken", credential.csrf);
    headers.set("Content-Type", "application/json");
    const response = await fetchImpl(url, { ...options, headers, redirect: "error" });
    if ([401, 403, 429].includes(response.status)) {
      const seconds = Number(response.headers.get("Retry-After"));
      const wait = Number.isInteger(seconds) && seconds > 0 ? ` Retry after ${seconds} seconds.` : "";
      const error = new Error(`Live verification blocked (HTTP ${response.status}).${wait} No retry or quota reset was attempted.`);
      error.code = "VOICE_CHECK_BLOCKED";
      throw error;
    }
    return response;
  };
}
