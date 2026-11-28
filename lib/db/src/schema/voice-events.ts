import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Aggregate operator signal only: no resident ID, audio, transcript, signed URL,
// provider response body, or credential is stored.
// outcome: local_limit | provider_failure
// reason (local_limit): pilot_daily | resident_daily | pilot_concurrent | resident_active
// reason (provider_failure): provider_rate_limited | provider_error | provider_timeout
export const voiceEventsTable = pgTable("voice_events", {
  id: uuid("id").primaryKey(),
  kind: text("kind").notNull(),
  outcome: text("outcome").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("voice_events_created_idx").on(table.createdAt)]);
export type VoiceEvent = typeof voiceEventsTable.$inferSelect;
