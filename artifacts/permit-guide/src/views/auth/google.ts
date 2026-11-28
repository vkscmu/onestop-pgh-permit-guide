import { googleRedirect } from "@/lib/api";
import { basePath } from "@/lib/config";
import { returnToFromLocation } from "@/lib/auth";

/** Sends the resident to Google, then back through /auth/callback to the page they came from. */
export function continueWithGoogle() {
  const callback = new URL(`${basePath()}/auth/callback`, window.location.origin);
  callback.searchParams.set("returnTo", returnToFromLocation());
  googleRedirect(callback.toString(), "login");
}
