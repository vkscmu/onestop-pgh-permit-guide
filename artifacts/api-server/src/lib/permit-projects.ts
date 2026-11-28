import { and, eq } from "drizzle-orm";
import { db, permitDraftsTable as drafts } from "@workspace/db";

/** Backward-compatible home for old clients and the existing fence simulator.
 * Never resolve an unspecified project by whichever row the database returns first.
 */
export async function defaultProject(ownerId: string) {
  await db.insert(drafts).values({ ownerId, isDefault: true }).onConflictDoNothing();
  const [draft] = await db.select().from(drafts).where(and(eq(drafts.ownerId, ownerId), eq(drafts.isDefault, true)));
  return draft;
}

export async function ownedProject(ownerId: string, id?: string) {
  if (!id) return defaultProject(ownerId);
  const [draft] = await db.select().from(drafts).where(and(eq(drafts.id, id), eq(drafts.ownerId, ownerId)));
  return draft;
}

export function projectSummary(draft: typeof drafts.$inferSelect) {
  return { id: draft.id, name: draft.name, isDefault: draft.isDefault, revision: draft.revision,
    updatedAt: draft.updatedAt?.toISOString() ?? null };
}
