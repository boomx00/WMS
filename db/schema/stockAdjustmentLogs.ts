import { pgTable, serial, text, integer, timestamp, boolean, pgEnum, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { locations } from "./locations";
import { users } from "./users";
import { items } from "./items";
import { locationStockEvents } from "./locationStock";
import { qty } from "./qty";

// System Control single-row adjustments, one row per submit — the history
// lists under the Adjust Location / Adjust Packs / Adjust Pallet Qty tabs.
// (Adjust Bulk has its own bulk_adjustments tables.)
//
//   LOCATION    /api/location-stock/adjust — cartons at a location. On a
//               staging location (unmarked_only = true) previous/new are the
//               unmarked (ecer) quantity, not the location total.
//   PACKS       /api/location-stock/adjust-packs — loose packs; previous/new
//               are in packs.
//   PALLET_QTY  /api/pallets/correct-quantity — one pallet's quantity;
//               pallet_label and work_order_number say which.
//
// previous/new are null only on rows backfilled from before this table
// existed (only the delta was known then).

export const stockAdjustmentKindEnum = pgEnum("stock_adjustment_kind", ["LOCATION", "PACKS", "PALLET_QTY"]);

export const stockAdjustmentLogs = pgTable(
  "stock_adjustment_logs",
  {
    id: serial("id").primaryKey(),
    kind: stockAdjustmentKindEnum("kind").notNull(),
    locationId: integer("location_id")
      .notNull()
      .references(() => locations.id),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    palletLabel: text("pallet_label"),
    workOrderNumber: text("work_order_number"),
    previousQuantity: qty("previous_quantity"),
    newQuantity: qty("new_quantity"),
    delta: qty("delta").notNull(),
    unmarkedOnly: boolean("unmarked_only").notNull().default(false),
    reason: text("reason"),
    // The ledger row this adjustment wrote.
    eventId: integer("event_id").references(() => locationStockEvents.id),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("stock_adjustment_logs_kind_created_idx").on(table.kind, table.createdAt)]
);

export const stockAdjustmentLogsRelations = relations(stockAdjustmentLogs, ({ one }) => ({
  location: one(locations, { fields: [stockAdjustmentLogs.locationId], references: [locations.id] }),
  item: one(items, { fields: [stockAdjustmentLogs.itemId], references: [items.id] }),
  user: one(users, { fields: [stockAdjustmentLogs.userId], references: [users.id] }),
  event: one(locationStockEvents, { fields: [stockAdjustmentLogs.eventId], references: [locationStockEvents.id] }),
}));
