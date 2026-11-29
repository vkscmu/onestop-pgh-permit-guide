import { api, ApiError } from "./api"

export interface StaffCode {
  id: number; code: string; label: string; maxUses: number; uses: number; expiresAt: string | null
  isActive: boolean; status: "active" | "revoked" | "expired" | "used up"; createdAt: string
  redemptions: { email: string; redeemedAt: string }[]
}
interface Sums { calls: number; errors: number; promptTokens: number; completionTokens: number }
export interface StaffUsage {
  days: number; totals: Sums
  byDay: (Sums & { date: string })[]
  byUser: (Sums & { user_id: string | null; email: string | null; lastUsed: string })[]
  byKind: (Sums & { kind: string })[]
  recentErrors: { at: string; kind: string; workflow: string; errorType: string; email: string | null }[]
}
export interface StaffUser {
  id: string; email: string; isActive: boolean; isStaff: boolean
  joinedAt: string; lastLogin: string | null; callsLast7Days: number
}

/** Thrown for 401/403 so the page can explain how to get access. */
export class StaffError extends Error {
  constructor(public status: number, message: string, public accountId?: string) { super(message) }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await api(`/api/staff${path}`, {
    ...init,
    headers: { ...(init.method && init.method !== "GET" ? { "X-Requested-With": "permit-guide" } : {}), ...init.headers },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new StaffError(res.status, body?.error ?? "Not allowed", body?.accountId)
    throw new ApiError(res.status, { detail: body?.error ?? "Request failed" })
  }
  return body as T
}

export const staffApi = {
  codes: () => call<{ codes: StaffCode[] }>("/access-codes"),
  createCodes: (data: { label: string; maxUses: number; expiresInDays: number | null; count: number }) =>
    call<{ codes: StaffCode[] }>("/access-codes", { method: "POST", body: JSON.stringify(data) }),
  setCodeActive: (id: number, isActive: boolean) =>
    call<{ code: StaffCode }>(`/access-codes/${id}`, { method: "PATCH", body: JSON.stringify({ isActive }) }),
  usage: (days: number) => call<StaffUsage>(`/usage?days=${days}`),
  users: () => call<{ users: StaffUser[] }>("/users"),
  setUserActive: (id: string, active: boolean) =>
    call<{ user: StaffUser }>(`/users/${id}/${active ? "restore" : "pause"}`, { method: "POST", body: "{}" }),
}
