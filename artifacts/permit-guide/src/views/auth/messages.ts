import { ApiError } from "@/lib/api";

export const FAILURE = "Sign-in is unavailable right now. Your drafts in this browser are unchanged; please try again.";

const CODES: Record<string, string> = {
  email_taken: "An account with this email already exists.",
  access_code_required: "An access code is required.",
  access_code_invalid: "That access code is not valid.",
  signup_closed: "Account creation is closed right now.",
};

/** What went wrong with a login or signup request, in the resident's terms. */
export function authErrorMessage(error: unknown, mode: "login" | "signup") {
  if (!(error instanceof ApiError)) return FAILURE;
  const code = error.code();
  if (code && CODES[code]) return CODES[code];
  if (error.errors.length) return error.message;
  if (error.status === 409) return "You are already signed in. Reload the page to continue.";
  if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  // allauth answers a closed signup with a bare 403.
  if (error.status === 403 && mode === "signup") return CODES.signup_closed;
  // 401 after signup: the account exists but waits on an emailed confirmation.
  if (error.status === 401 && mode === "signup") return "Check your email to confirm your address, then sign in.";
  return FAILURE;
}
