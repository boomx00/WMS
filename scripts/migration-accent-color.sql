-- Accent color (Settings → General → Accent color, lib/accentColor.ts).
-- Run this BEFORE deploying the code (the layout falls back to amber if it
-- hasn't run, but Settings can't save a color until it has):
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts/migration-accent-color.sql
-- PowerShell, local:
--   Get-Content scripts\migration-accent-color.sql | docker exec -i wms-db psql -U postgres -d wms_v2

ALTER TABLE settings
  ADD COLUMN IF NOT EXISTS accent_color text NOT NULL DEFAULT '#f59e0b';
