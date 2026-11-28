import { pgTable, uuid, varchar, integer, timestamp, text, index, uniqueIndex, jsonb, boolean } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { usersTable } from "./auth";

// Stable IDs preserve all supporting-file associations when an account gains projects.
export const permitDraftsTable = pgTable("permit_drafts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: varchar("owner_id").notNull().references(() => usersTable.id),
  name: varchar("name", { length: 100 }).notNull().default("My first project"),
  isDefault: boolean("is_default").notNull().default(false),
  snapshot: jsonb("snapshot"),
  // Independent workflow revisions prevent new simulators or old ROW clients
  // from overwriting one another's answers on the same named project.
  workflowSnapshots: jsonb("workflow_snapshots").notNull().default({}),
  revision: integer("revision").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
}, t => [
  index("permit_drafts_owner").on(t.ownerId),
  uniqueIndex("permit_drafts_default_owner").on(t.ownerId).where(sql`${t.isDefault} = true`),
]);
export const documentsTable = pgTable("permit_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  draftId: uuid("draft_id").notNull().references(() => permitDraftsTable.id),
  ownerId: varchar("owner_id").notNull().references(() => usersTable.id),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  contentType: text("content_type").notNull(),
  category: text("category").notNull().default(""),
  comments: text("comments").notNull().default(""),
  workflow: text("workflow").notNull().default("right-of-way"),
  state: text("state").notNull().default("pending"),
  uploadPath: text("upload_path").notNull(),
  objectPath: text("object_path"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("permit_documents_owner").on(t.ownerId)]);
export const insertDocumentSchema = createInsertSchema(documentsTable).omit({ id: true, createdAt: true });
export type PermitDocument = typeof documentsTable.$inferSelect;
