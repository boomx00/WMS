-- Adjustment approval (System Control → Approvals, lib/adjustments.ts).
-- Adjust Location / Adjust Bulk from a role without "Approve adjustments"
-- wait here until a Manager (or a role ticked on /permissions) approves them.
-- Run this BEFORE deploying the code:
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts/migration-adjustment-approvals.sql
-- PowerShell, local:
--   Get-Content scripts\migration-adjustment-approvals.sql | docker exec -i wms-db psql -U postgres -d wms_v2

BEGIN;

-- Settings → General → Adjustment approval (on by default).
ALTER TABLE settings
  ADD COLUMN IF NOT EXISTS adjustment_approval_required boolean NOT NULL DEFAULT true;

DO $$ BEGIN
  CREATE TYPE adjustment_request_kind AS ENUM ('LOCATION', 'BULK');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE adjustment_request_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS adjustment_requests (
  id                 serial PRIMARY KEY,
  request_code       text NOT NULL,
  kind               adjustment_request_kind NOT NULL,
  status             adjustment_request_status NOT NULL DEFAULT 'PENDING',
  note               text,
  line_count         integer NOT NULL DEFAULT 0,
  requested_by       integer NOT NULL REFERENCES users(id),
  requested_at       timestamp NOT NULL DEFAULT now(),
  reviewed_by        integer REFERENCES users(id),
  reviewed_at        timestamp,
  review_note        text,
  bulk_adjustment_id integer REFERENCES bulk_adjustments(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS adjustment_requests_code_idx ON adjustment_requests (request_code);
CREATE INDEX IF NOT EXISTS adjustment_requests_status_idx ON adjustment_requests (status, requested_at);

CREATE TABLE IF NOT EXISTS adjustment_request_lines (
  id                      serial PRIMARY KEY,
  request_id              integer NOT NULL REFERENCES adjustment_requests(id) ON DELETE CASCADE,
  location_id             integer NOT NULL REFERENCES locations(id),
  item_id                 integer NOT NULL REFERENCES items(id),
  system_quantity         numeric(14, 3) NOT NULL,
  requested_quantity      numeric(14, 3) NOT NULL,
  delta                   numeric(14, 3) NOT NULL,
  unmarked_only           boolean NOT NULL DEFAULT false,
  applied_previous        numeric(14, 3),
  applied_new             numeric(14, 3),
  stock_adjustment_log_id integer REFERENCES stock_adjustment_logs(id)
);

CREATE INDEX IF NOT EXISTS adjustment_request_lines_request_idx ON adjustment_request_lines (request_id);
CREATE INDEX IF NOT EXISTS adjustment_request_lines_log_idx ON adjustment_request_lines (stock_adjustment_log_id);

COMMIT;

-- Who can approve: Manager always. Tick "↳ Approve adjustments" under
-- System Control on /permissions for any other role (no rows needed here).
