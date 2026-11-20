import { pgTable, uuid, varchar, integer, timestamp, text, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { usersTable } from "./auth";

// One supporting-document folder for each resident's current practice draft.
export const permitDraftsTable = pgTable("permit_drafts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: varchar("owner_id").notNull().unique().references(() => usersTable.id),
});
export const documentsTable = pgTable("permit_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  draftId: uuid("draft_id").notNull().references(() => permitDraftsTable.id),
  ownerId: varchar("owner_id").notNull().references(() => usersTable.id),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  contentType: text("content_type").notNull(),
  category: text("category").notNull().default(""),
  state: text("state").notNull().default("pending"),
  uploadPath: text("upload_path").notNull(),
  objectPath: text("object_path"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("permit_documents_owner").on(t.ownerId)]);
export const insertDocumentSchema = createInsertSchema(documentsTable).omit({ id: true, createdAt: true });
export type PermitDocument = typeof documentsTable.$inferSelect;
