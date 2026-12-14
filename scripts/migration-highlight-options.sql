-- Settings → Appearance → Highlights (lib/highlightOptions.ts): which parts of
-- the opened-row / table-header styling show. Default: left bar, and the
-- opened row's column headers in the accent color — no tint, no arrow color,
-- no box, plain headers, no header line.
-- Run this BEFORE deploying the code (the layout falls back to the default if
-- it hasn't run, but Settings can't save until it has). Safe to run again: it
-- also resets an existing setting to that default.
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts/migration-highlight-options.sql
-- PowerShell, local:
--   Get-Content scripts\migration-highlight-options.sql | docker exec -i wms-db psql -U postgres -d wms_v2

ALTER TABLE settings
  ADD COLUMN IF NOT EXISTS highlight_options text[] NOT NULL DEFAULT '{bar,headtext}'::text[];

ALTER TABLE settings
  ALTER COLUMN highlight_options SET DEFAULT '{bar,headtext}'::text[];

UPDATE settings SET highlight_options = '{bar,headtext}'::text[];
