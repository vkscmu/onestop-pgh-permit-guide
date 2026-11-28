/**
 * Origin of the Django API. Empty means same origin: on Replit, path routing
 * serves Django under /api next to this app. Set NEXT_PUBLIC_API_URL to talk
 * to a separately hosted backend (e.g. http://localhost:8000 locally).
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** This app's URL prefix ("" at the root), from next.config.ts. Read per call so tests can vary it. */
export function basePath() {
  return (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");
}

/** allauth's headless browser API on the Django backend. */
export const ALLAUTH = "/api/_allauth/browser/v1";
