-- Border color (Settings → Appearance → Border color, lib/accentColor.ts):
-- every grey border shade in the app is derived from it.
-- Run this BEFORE deploying the code (the layout falls back to the default
-- grey if it hasn't run, but Settings can't save a color until it has):
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts/migration-border-color.sql
-- PowerShell, local:
--   Get-Content scripts\migration-border-color.sql | docker exec -i wms-db psql -U postgres -d wms_v2

ALTER TABLE settings
  ADD COLUMN IF NOT EXISTS border_color text NOT NULL DEFAULT '#3f3f46';
