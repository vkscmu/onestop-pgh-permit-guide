import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// No audio, transcript, signed connection URL, or provider credential is stored.
export const voiceUsageTable = pgTable("voice_usage", {
  id: uuid("id").primaryKey(),
  resident: text("resident").notNull(),
  kind: text("kind").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  leaseUntil: timestamp("lease_until", { withTimezone: true }).notNull(),
}, table => [index("voice_usage_created_idx").on(table.createdAt)]);
export const insertVoiceUsageSchema = createInsertSchema(voiceUsageTable);
export type VoiceUsage = typeof voiceUsageTable.$inferSelect;
