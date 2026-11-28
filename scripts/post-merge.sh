#!/bin/bash
set -e
pnpm install --frozen-lockfile
node lib/db/scripts/migrate-project-drafts.mjs
pnpm --filter @workspace/db run push
