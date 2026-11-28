import pg from "pg";

// Run before schema push, both locally and after merge. Never replace draft IDs
// or reassign files. The marker is set only when upgrading the single-draft schema.
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(1741717)");
  await client.query(`
    DO $migration$
    BEGIN
      IF to_regclass('public.permit_drafts') IS NOT NULL THEN
        ALTER TABLE permit_drafts ADD COLUMN IF NOT EXISTS name varchar(100) NOT NULL DEFAULT 'My first project';
        ALTER TABLE permit_drafts ADD COLUMN IF NOT EXISTS workflow_snapshots jsonb NOT NULL DEFAULT '{}'::jsonb;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'permit_drafts' AND column_name = 'is_default') THEN
          ALTER TABLE permit_drafts ADD COLUMN is_default boolean NOT NULL DEFAULT false;
          UPDATE permit_drafts SET is_default = true;
        END IF;
        ALTER TABLE permit_drafts DROP CONSTRAINT IF EXISTS permit_drafts_owner_id_unique;
        CREATE INDEX IF NOT EXISTS permit_drafts_owner ON permit_drafts(owner_id);
        CREATE UNIQUE INDEX IF NOT EXISTS permit_drafts_default_owner ON permit_drafts(owner_id) WHERE is_default = true;
      END IF;
    END $migration$;
  `);
  await client.query("COMMIT");
  console.info("Project draft migration finished without changing draft or document IDs.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
