import { readCsrfToken } from "@workspace/api-client-react"
import { ALLAUTH, API_URL } from "./config"
import type { AllauthError, AppConfig, EmailStatus, User } from "./types"

// Read the CSRF cookie fresh on every call — Django rotates it on login, so a
// value captured earlier is stale and the first post-login mutation 403s.
export async function api(path: string, init: RequestInit = {}) {
  return fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(init.method && init.method !== "GET"
        ? { "X-CSRFToken": readCsrfToken() ?? "" }
        : {}),
      ...init.headers,
    },
  })
}

// allauth errors are {status, errors: [{message, code, param?}]}; this
// project's own DRF views return {detail, code}. Normalize both to `errors`.
function toErrors(body: unknown): AllauthError["errors"] {
  if (!body || typeof body !== "object") return []
  const b = body as Partial<AllauthError> & { detail?: string; code?: string }
  if (b.errors) return b.errors
  if (b.detail) return [{ message: b.detail, code: b.code ?? "" }]
  return []
}

export class ApiError extends Error {
  status: number
  errors: AllauthError["errors"]

  constructor(status: number, body: unknown) {
    const errors = toErrors(body)
    super(errors.map((e) => e.message).join(" ") || "Request failed")
    this.status = status
    this.errors = errors
  }

  code() {
    return this.errors[0]?.code
  }
}

async function parseOrThrow<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body)
  return body as T
}

export function getConfig() {
  return api("/api/config/").then((res) => parseOrThrow<AppConfig>(res))
}

export function getEmailStatus(email: string) {
  return api(`/api/auth/email-status/?email=${encodeURIComponent(email)}`).then(
    (res) => {
      if (res.status === 404) return null
      return parseOrThrow<EmailStatus>(res)
    }
  )
}

// 400 means invalid, expired or used up — that has to reject, not resolve.
export function validateAccessCode(code: string) {
  return api("/api/auth/access-code/", {
    method: "POST",
    body: JSON.stringify({ code }),
  }).then((res) => parseOrThrow<{ valid: boolean }>(res))
}

/**
 * The signed-in resident, or null. Uses this app's /api/auth/user rather than
 * allauth's session endpoint because it also sets the csrftoken cookie that
 * every later write (and login/signup itself) must echo back.
 */
export async function getSession(): Promise<User | null> {
  const res = await api("/api/auth/user")
  const body = await parseOrThrow<{ user: User | null }>(res)
  return body.user ?? null
}

// --- allauth ---

export function login(email: string, password: string) {
  return api(`${ALLAUTH}/auth/login`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  }).then((res) => parseOrThrow<{ data: { user: unknown } }>(res))
}

export function signup(
  email: string,
  password: string,
  access_code?: string
) {
  return api(`${ALLAUTH}/auth/signup`, {
    method: "POST",
    body: JSON.stringify({ email, password, access_code }),
  }).then((res) => parseOrThrow<{ data: { user: unknown } }>(res))
}

export async function logout() {
  // Responds 401, not 200 — the body is the new, unauthenticated session
  // state. That's success, not failure.
  await api(`${ALLAUTH}/auth/session`, { method: "DELETE" })
}

export function requestPasswordReset(email: string) {
  return api(`${ALLAUTH}/auth/password/request`, {
    method: "POST",
    body: JSON.stringify({ email }),
  })
}

export function resetPassword(key: string, password: string) {
  return api(`${ALLAUTH}/auth/password/reset`, {
    method: "POST",
    body: JSON.stringify({ key, password }),
  })
}

/**
 * Google uses a full-page form POST so allauth can redirect to Google and
 * back. `callbackUrl` is this app's /auth/callback, carrying the page to
 * return to.
 */
export function googleRedirect(callbackUrl: string, process: "login" | "connect" = "login") {
  const form = document.createElement("form")
  form.method = "POST"
  form.action = `${API_URL}${ALLAUTH}/auth/provider/redirect`
  const fields = {
    provider: "google",
    callback_url: callbackUrl,
    process,
    csrfmiddlewaretoken: readCsrfToken() ?? "",
  }
  for (const [k, v] of Object.entries(fields)) {
    const input = document.createElement("input")
    input.type = "hidden"
    input.name = k
    input.value = v
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}
