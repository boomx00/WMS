-- Fill previous / new on the backfilled history rows (stock_adjustment_logs
-- rows from before 2026-12-08, where only the delta was known).
-- Only rows that can be reconstructed safely are filled; the rest stay "—".
-- Touches nothing but previous_quantity / new_quantity where they are null.
--
-- Run (cmd, from the WMS folder):
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts\backfill_adjustment_prev_new.sql

BEGIN;

-- 1. Adjust Pallet Qty ------------------------------------------------------
-- From the pallet's own events. Filled only when the pallet's first event
-- set its quantity (INBOUND / DEFAULT_INBOUND / SPLIT / MOVED) and every
-- event between that and the correction was another ADJUSTMENT or a
-- CONFIRMED (which doesn't change quantity). Then:
--   previous = opening quantity + earlier adjustments
--   new      = previous + delta
-- A pallet that was shipped from, moved or re-used in between is skipped.

WITH matched AS (
  SELECT sal.id AS log_id, sal.delta, pe.id AS pe_id, pe.pallet_id, pe.created_at
  FROM stock_adjustment_logs sal
  JOIN location_stock_events lse ON lse.id = sal.event_id
  JOIN pallet_events pe
    ON  pe.type = 'ADJUSTMENT'
    AND pe.created_at = lse.created_at
    AND pe.location_id = lse.destination_location_id
    AND pe.quantity = lse.quantity
    AND pe.user_id = lse.user_id
  JOIN pallets p ON p.id = pe.pallet_id AND p.label = sal.pallet_label
  WHERE sal.kind = 'PALLET_QTY'
    AND sal.previous_quantity IS NULL
),
ordered AS (
  SELECT pe.id, pe.pallet_id, pe.type, pe.quantity, pe.created_at,
         row_number() OVER (PARTITION BY pe.pallet_id ORDER BY pe.created_at, pe.id) AS rn
  FROM pallet_events pe
  WHERE pe.pallet_id IN (SELECT pallet_id FROM matched)
),
calc AS (
  SELECT m.log_id, m.delta,
         o1.type     AS opening_type,
         o1.quantity AS opening_qty,
         (SELECT coalesce(sum(o.quantity), 0) FROM ordered o
           WHERE o.pallet_id = m.pallet_id AND o.rn > 1 AND o.type = 'ADJUSTMENT'
             AND (o.created_at, o.id) < (m.created_at, m.pe_id)) AS earlier_adj,
         (SELECT count(*) FROM ordered o
           WHERE o.pallet_id = m.pallet_id AND o.rn > 1
             AND o.type NOT IN ('ADJUSTMENT', 'CONFIRMED')
             AND (o.created_at, o.id) < (m.created_at, m.pe_id)) AS other_events
  FROM matched m
  JOIN ordered o1 ON o1.pallet_id = m.pallet_id AND o1.rn = 1 AND o1.id <> m.pe_id
)
UPDATE stock_adjustment_logs sal
SET previous_quantity = c.opening_qty + c.earlier_adj,
    new_quantity      = c.opening_qty + c.earlier_adj + c.delta
FROM calc c
WHERE sal.id = c.log_id
  AND c.opening_type IN ('INBOUND', 'DEFAULT_INBOUND', 'SPLIT', 'MOVED')
  AND c.other_events = 0
  AND c.opening_qty + c.earlier_adj + c.delta >= 0;

-- 2. Adjust Packs -----------------------------------------------------------
-- Running loose-packs balance per (packs location, SKU) from the ledger:
-- packs into the destination, out of the source. Filled only for pairs
-- whose full ledger sum still equals location_stock.loose_packs today, so
-- a pair with any unledgered change is skipped rather than guessed.

WITH moves AS (
  SELECT e.id, e.item_id, v.loc, v.signed
  FROM location_stock_events e
  CROSS JOIN LATERAL (VALUES (e.destination_location_id, e.loose_packs),
                             (e.source_location_id, -e.loose_packs)) AS v(loc, signed)
  WHERE e.loose_packs <> 0 AND v.loc IS NOT NULL
),
running AS (
  SELECT id, item_id, loc, signed,
         sum(signed) OVER (PARTITION BY item_id, loc ORDER BY id) AS after_qty
  FROM moves
),
consistent AS (
  SELECT t.item_id, t.loc
  FROM (SELECT item_id, loc, sum(signed) AS total FROM moves GROUP BY item_id, loc) t
  LEFT JOIN location_stock ls ON ls.item_id = t.item_id AND ls.location_id = t.loc
  WHERE coalesce(ls.loose_packs, 0) = t.total
)
UPDATE stock_adjustment_logs sal
SET previous_quantity = r.after_qty - r.signed,
    new_quantity      = r.after_qty
FROM running r
JOIN consistent c ON c.item_id = r.item_id AND c.loc = r.loc
WHERE sal.kind = 'PACKS'
  AND sal.previous_quantity IS NULL
  AND r.id = sal.event_id
  AND r.loc = sal.location_id;

-- 3. What's left blank ------------------------------------------------------

SELECT kind,
       count(*) FILTER (WHERE previous_quantity IS NOT NULL) AS filled,
       count(*) FILTER (WHERE previous_quantity IS NULL)     AS still_blank
FROM stock_adjustment_logs
GROUP BY kind
ORDER BY kind;

COMMIT;
