import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { adjustmentRequestLines, adjustmentRequests, items, locations, stockAdjustmentLogs, users } from "@/db/schema";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getSession } from "@/lib/auth";
import { denyUnlessAllowed } from "@/lib/pagePermissions";
import type { ActionKey } from "@/lib/pages";

// GET /api/stock-adjustments?kind=LOCATION|PACKS|PALLET_QTY&q=&limit=
// The history lists under System Control's Adjust Location / Adjust Packs /
// Adjust Pallet Qty tabs, newest first. q matches location, SKU, product,
// pallet label, MO or reason. Each kind needs its own tab's permission.
// Rows that went through approval (lib/adjustments.ts) carry the request
// code and who approved them; `username` is still who requested it.

const KIND_ACTION = {
  LOCATION: "scan.adjustLocation",
  PACKS: "scan.adjustPacks",
  PALLET_QTY: "scan.correctQty",
} as const satisfies Record<string, ActionKey>;

type Kind = keyof typeof KIND_ACTION;

export type StockAdjustmentRow = {
  id: number;
  createdAt: string;
  locationCode: string;
  itemSku: string;
  itemName: string | null;
  palletLabel: string | null;
  workOrderNumber: string | null;
  previousQuantity: number | null;
  newQuantity: number | null;
  delta: number;
  unmarkedOnly: boolean;
  reason: string | null;
  username: string | null;
  requestCode: string | null;
  approvedBy: string | null;
};

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const kind = req.nextUrl.searchParams.get("kind") as Kind | null;
  if (!kind || !(kind in KIND_ACTION)) {
    return NextResponse.json({ error: "kind must be LOCATION, PACKS or PALLET_QTY" }, { status: 400 });
  }

  const denied = await denyUnlessAllowed(session, KIND_ACTION[kind]);
  if (denied) return denied;

  const q = (req.nextUrl.searchParams.get("q") ?? "").replace(/\0/g, "").trim();
  const rawLimit = Number(req.nextUrl.searchParams.get("limit"));
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, MAX_LIMIT) : DEFAULT_LIMIT;

  const s = stockAdjustmentLogs;
  const approver = alias(users, "approver");
  const pattern = `%${q}%`;
  const search = q
    ? or(
        ilike(locations.code, pattern),
        ilike(items.sku, pattern),
        ilike(items.name, pattern),
        ilike(s.palletLabel, pattern),
        ilike(s.workOrderNumber, pattern),
        ilike(s.reason, pattern),
        ilike(adjustmentRequests.requestCode, pattern)
      )
    : undefined;

  // One extra row tells the client whether there's more to load.
  const rows = await db
    .select({
      id: s.id,
      createdAt: s.createdAt,
      locationCode: locations.code,
      itemSku: items.sku,
      itemName: items.name,
      palletLabel: s.palletLabel,
      workOrderNumber: s.workOrderNumber,
      previousQuantity: s.previousQuantity,
      newQuantity: s.newQuantity,
      delta: s.delta,
      unmarkedOnly: s.unmarkedOnly,
      reason: s.reason,
      username: users.username,
      requestCode: adjustmentRequests.requestCode,
      approvedBy: approver.username,
    })
    .from(s)
    .innerJoin(locations, eq(s.locationId, locations.id))
    .innerJoin(items, eq(s.itemId, items.id))
    .leftJoin(users, eq(s.userId, users.id))
    .leftJoin(adjustmentRequestLines, eq(adjustmentRequestLines.stockAdjustmentLogId, s.id))
    .leftJoin(adjustmentRequests, eq(adjustmentRequests.id, adjustmentRequestLines.requestId))
    .leftJoin(approver, eq(approver.id, adjustmentRequests.reviewedBy))
    .where(and(eq(s.kind, kind), search))
    .orderBy(desc(s.createdAt), desc(s.id))
    .limit(limit + 1);

  return NextResponse.json({
    rows: rows.slice(0, limit),
    hasMore: rows.length > limit,
  });
}
