-- System Control adjustment history + Dashboard MO correction fix
-- Run interactively (it ends with an open transaction for you to check):
--   docker cp stock_adjustment_logs.sql wms-db:/tmp/
--   docker exec -it wms-db psql -U postgres -d wms_v2
--   \i /tmp/stock_adjustment_logs.sql
--   COMMIT;   -- after checking the two result tables at the end
-- Apply BEFORE deploying the new code (the new routes write to this table).

BEGIN;

-- 1. History table ---------------------------------------------------------

CREATE TYPE stock_adjustment_kind AS ENUM ('LOCATION', 'PACKS', 'PALLET_QTY');

CREATE TABLE stock_adjustment_logs (
  id                serial PRIMARY KEY,
  kind              stock_adjustment_kind NOT NULL,
  location_id       integer NOT NULL REFERENCES locations(id),
  item_id           integer NOT NULL REFERENCES items(id),
  pallet_label      text,
  work_order_number text,
  previous_quantity numeric(14, 3),
  new_quantity      numeric(14, 3),
  delta             numeric(14, 3) NOT NULL,
  unmarked_only     boolean NOT NULL DEFAULT false,
  reason            text,
  event_id          integer REFERENCES location_stock_events(id),
  user_id           integer NOT NULL REFERENCES users(id),
  created_at        timestamp NOT NULL DEFAULT now()
);

CREATE INDEX stock_adjustment_logs_kind_created_idx ON stock_adjustment_logs (kind, created_at);

-- 2. Backfill past Adjust Pallet Qty corrections ---------------------------
-- The route wrote a pallet_events ADJUSTMENT and a location_stock_events
-- ADJUSTMENT in one transaction, so both rows share the exact created_at.
-- previous / new weren't recorded back then — left null (shown as "—").

INSERT INTO stock_adjustment_logs
  (kind, location_id, item_id, pallet_label, work_order_number, delta, event_id, user_id, created_at)
SELECT 'PALLET_QTY', pe.location_id, p.item_id, p.label, p.work_order_number, lse.quantity, lse.id, lse.user_id, lse.created_at
FROM pallet_events pe
JOIN pallets p ON p.id = pe.pallet_id
JOIN location_stock_events lse
  ON  lse.type = 'ADJUSTMENT'
  AND lse.created_at = pe.created_at
  AND lse.item_id = p.item_id
  AND lse.destination_location_id = pe.location_id
  AND lse.quantity = pe.quantity
  AND lse.user_id = pe.user_id
  AND lse.bulk_adjustment_id IS NULL
  AND lse.loose_packs = 0
WHERE pe.type = 'ADJUSTMENT';

-- 3. Tag those ledger rows with their MO, so the Dashboard nets them in ----
-- (e.g. MO008932-DY 1,170 − 7 → 1,163). System-made pallets are skipped.

UPDATE location_stock_events lse
SET work_order_number = sal.work_order_number
FROM stock_adjustment_logs sal
WHERE sal.kind = 'PALLET_QTY'
  AND sal.event_id = lse.id
  AND lse.work_order_number IS NULL
  AND sal.work_order_number NOT IN ('INITIAL-STOCK', 'SHIPMENT-CORRECTION');

-- 4. Backfill past Adjust Packs (the only ADJUSTMENT rows with loose packs
-- outside a bulk adjustment). previous / new left null.

INSERT INTO stock_adjustment_logs
  (kind, location_id, item_id, delta, event_id, user_id, created_at)
SELECT 'PACKS', lse.destination_location_id, lse.item_id, lse.loose_packs, lse.id, lse.user_id, lse.created_at
FROM location_stock_events lse
WHERE lse.type = 'ADJUSTMENT'
  AND lse.loose_packs <> 0
  AND lse.bulk_adjustment_id IS NULL;

-- (Past Adjust Location rows can't be told apart from Stock Opname per-row
-- adjusts in the ledger, so that history starts from this deploy.)

-- 5. Check before committing -------------------------------------------------

SELECT kind, count(*) FROM stock_adjustment_logs GROUP BY kind;

SELECT lse.type, lse.work_order_number, sum(lse.quantity) AS qty
FROM location_stock_events lse
WHERE lse.work_order_number = 'MO008932-DY'
GROUP BY lse.type, lse.work_order_number;

-- If the numbers look right:  COMMIT;
-- Otherwise:                  ROLLBACK;
