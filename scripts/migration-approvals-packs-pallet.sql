-- Adjustment approval for Adjust Packs and Adjust Pallet Qty
-- (System Control -> Approvals, lib/adjustments.ts).
-- Needs migration-adjustment-approvals.sql to have been run already.
-- Run this BEFORE deploying the code. Safe to run more than once:
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts/migration-approvals-packs-pallet.sql
-- PowerShell, local:
--   Get-Content scripts\migration-approvals-packs-pallet.sql | docker exec -i wms-db psql -U postgres -d wms_v2

ALTER TYPE adjustment_request_kind ADD VALUE IF NOT EXISTS 'PACKS';
ALTER TYPE adjustment_request_kind ADD VALUE IF NOT EXISTS 'PALLET_QTY';

ALTER TABLE adjustment_request_lines
  ADD COLUMN IF NOT EXISTS pallet_id integer REFERENCES pallets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pallet_label text;

CREATE INDEX IF NOT EXISTS adjustment_request_lines_pallet_idx ON adjustment_request_lines (pallet_id);
