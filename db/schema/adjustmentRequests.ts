import { pgTable, serial, text, integer, timestamp, boolean, pgEnum, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { locations } from "./locations";
import { users } from "./users";
import { items } from "./items";
import { pallets } from "./pallets";
import { bulkAdjustments } from "./bulkAdjustments";
import { stockAdjustmentLogs } from "./stockAdjustmentLogs";
import { qty } from "./qty";

// Adjustment approval (lib/adjustments.ts). While Settings → General →
// "Adjustment approval" is on, an Adjust Location, Adjust Bulk, Adjust Packs or
// Adjust Pallet Qty submitted by someone who can't approve adjustments (permission scan.approveAdjustments)
// doesn't touch stock: it's saved here as PENDING. Approving it writes it to
// stock exactly like a direct adjustment (stock_adjustment_logs /
// bulk_adjustments + ledger rows), credited to the person who requested it.
//
// What's applied on approval is each line's DELTA (requested − system qty at
// request time), not "set to requested": stock that moved in the meantime
// (picks, ships) is already in the ledger and must not be undone.

export const adjustmentRequestKindEnum = pgEnum("adjustment_request_kind", [
  "LOCATION",
  "BULK",
  "PACKS", // quantities are loose packs
  "PALLET_QTY", // quantities are one pallet's own quantity
]);

export const adjustmentRequestStatusEnum = pgEnum("adjustment_request_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
]);

export const adjustmentRequests = pgTable(
  "adjustment_requests",
  {
    id: serial("id").primaryKey(),
    requestCode: text("request_code").notNull(), // "AR-0001"
    kind: adjustmentRequestKindEnum("kind").notNull(),
    status: adjustmentRequestStatusEnum("status").notNull().default("PENDING"),
    // The reason, or Adjust Bulk's description.
    note: text("note"),
    lineCount: integer("line_count").notNull().default(0),
    requestedBy: integer("requested_by")
      .notNull()
      .references(() => users.id),
    requestedAt: timestamp("requested_at").defaultNow().notNull(),
    // Who approved / rejected it (or the requester, for a cancel).
    reviewedBy: integer("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at"),
    reviewNote: text("review_note"),
    // Set when an approved BULK request was applied.
    bulkAdjustmentId: integer("bulk_adjustment_id").references(() => bulkAdjustments.id),
  },
  (table) => [
    uniqueIndex("adjustment_requests_code_idx").on(table.requestCode),
    index("adjustment_requests_status_idx").on(table.status, table.requestedAt),
  ]
);

export const adjustmentRequestLines = pgTable(
  "adjustment_request_lines",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id")
      .notNull()
      .references(() => adjustmentRequests.id, { onDelete: "cascade" }),
    locationId: integer("location_id")
      .notNull()
      .references(() => locations.id),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id),
    // System quantity when requested, what the requester counted, and the
    // difference — the part that gets applied.
    systemQuantity: qty("system_quantity").notNull(),
    requestedQuantity: qty("requested_quantity").notNull(),
    delta: qty("delta").notNull(),
    // Adjust Location on a staging location: quantities are the unmarked
    // (ecer) stock, as in stock_adjustment_logs.
    unmarkedOnly: boolean("unmarked_only").notNull().default(false),
    // PALLET_QTY only: which pallet. The label is kept as text so the request
    // still reads properly if the pallet row is ever deleted.
    palletId: integer("pallet_id").references(() => pallets.id, { onDelete: "set null" }),
    palletLabel: text("pallet_label"),
    // Filled in on approval: what the stock actually went from / to.
    appliedPrevious: qty("applied_previous"),
    appliedNew: qty("applied_new"),
    // LOCATION / PACKS / PALLET_QTY: the history row written on approval.
    stockAdjustmentLogId: integer("stock_adjustment_log_id").references(() => stockAdjustmentLogs.id),
  },
  (table) => [
    index("adjustment_request_lines_request_idx").on(table.requestId),
    index("adjustment_request_lines_log_idx").on(table.stockAdjustmentLogId),
    index("adjustment_request_lines_pallet_idx").on(table.palletId),
  ]
);

export const adjustmentRequestsRelations = relations(adjustmentRequests, ({ one, many }) => ({
  requester: one(users, { fields: [adjustmentRequests.requestedBy], references: [users.id] }),
  bulkAdjustment: one(bulkAdjustments, {
    fields: [adjustmentRequests.bulkAdjustmentId],
    references: [bulkAdjustments.id],
  }),
  lines: many(adjustmentRequestLines),
}));

export const adjustmentRequestLinesRelations = relations(adjustmentRequestLines, ({ one }) => ({
  request: one(adjustmentRequests, {
    fields: [adjustmentRequestLines.requestId],
    references: [adjustmentRequests.id],
  }),
  location: one(locations, { fields: [adjustmentRequestLines.locationId], references: [locations.id] }),
  item: one(items, { fields: [adjustmentRequestLines.itemId], references: [items.id] }),
}));
