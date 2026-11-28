import type { AuthUser } from "@workspace/api-client-react";

/** The signed-in resident, as returned by GET /api/auth/user (see openapi.yaml). */
export type User = AuthUser;

export interface AppConfig {
  project_name: string
  project_slug: string
  signup_enabled: boolean
  signup_requires_access_code: boolean
  social_providers: string[]
}

export interface AllauthError {
  status: number
  errors: Array<{ message: string; code: string; param?: string }>
}

export type EmailStatusMethod = "password" | "google" | null

export interface EmailStatus {
  exists: boolean
  method: EmailStatusMethod
}
