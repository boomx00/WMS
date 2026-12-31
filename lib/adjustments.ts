// Server-only: System Control's Adjust Location, Adjust Bulk, Adjust Packs
// and Adjust Pallet Qty — checking a line, writing it to stock, and adjustment approval (adjustment_requests).
//
// Approval: while Settings → General → "Adjustment approval" is on, an
// adjustment from someone without "Approve adjustments"
// (scan.approveAdjustments on /permissions; Manager always has it) is saved
// as a PENDING request and stock doesn't change. Approvers' own adjustments
// apply straight away, as before.
//
// On approval each line's DELTA (requested − system qty when requested) is
// applied to the stock as it is THEN, not "set to requested": anything picked
// or shipped in between is already in the ledger and must not be undone. If
// the delta would take a line below 0, the approval is refused (nothing is
// applied) — reject it and count again.
//
// Throws AdjustmentError for anything the user should see; routes turn it
// into a JSON error with its status.

import { db } from "@/lib/db";
import {
  adjustmentRequestLines,
  adjustmentRequests,
  bulkAdjustmentLines,
  bulkAdjustments,
  items,
  locationStock,
  locationStockEvents,
  locations,
  palletEvents,
  pallets,
  settings,
  stockAdjustmentLogs,
  users,
} from "@/db/schema";
import { and, asc, count, desc, eq, inArray, ne, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getItemQtyUnits, qtyDecimalsError } from "@/lib/units";
import { roundQty } from "@/lib/uom";
import { getUnclaimedQuantity } from "@/lib/unclaimedStock";
import { getMarkedBreakdownForItem } from "@/lib/markedStock";
import { getLocationByCode, getLocationById, isSingleSku, type LocationWithRules } from "@/lib/locationRules";
import { getPageAccess } from "@/lib/pagePermissions";
import { adjustLocationStock, adjustLoosePacks } from "@/lib/locationStock";
import { canDo, type PageAccess } from "@/lib/pages";

export class AdjustmentError extends Error {
  constructor(
    message: string,
    public status: number = 400
  ) {
    super(message);
  }
}

// For route catch blocks: AdjustmentError → its message and status; anything
// else is rethrown so real bugs still surface as 500s.
export function adjustmentErrorResponse(err: unknown): NextResponse {
  if (err instanceof AdjustmentError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

type Item = typeof items.$inferSelect;

// ------------------------------------------------------------
// Approval rules
// ------------------------------------------------------------

export async function isAdjustmentApprovalRequired(): Promise<boolean> {
  const [row] = await db
    .select({ required: settings.adjustmentApprovalRequired })
    .from(settings)
    .limit(1);
  return row?.required ?? true;
}

// Manager, or a role with "Approve adjustments" (and System Control) ticked.
// Checked for every client, not just web.
export async function canApproveAdjustments(userId: number): Promise<boolean> {
  return canDo(await getPageAccess(userId), "scan.approveAdjustments");
}

// Anyone who can submit one of the adjustments that need approval — they see
// their own requests under System Control → Approvals.
export function canRequestAdjustments(access: PageAccess | null): boolean {
  return (
    canDo(access, "scan.adjustLocation") ||
    canDo(access, "scan.adjustBulk") ||
    canDo(access, "scan.adjustPacks") ||
    canDo(access, "scan.correctQty")
  );
}

// Whether this user's adjustment has to wait for approval.
export async function needsApproval(userId: number): Promise<boolean> {
  if (!(await isAdjustmentApprovalRequired())) return false;
  return !(await canApproveAdjustments(userId));
}

// ------------------------------------------------------------
// Checking a line
// ------------------------------------------------------------

// Location + SKU + new quantity → the location (with rules) and item, or
// throws. `prefix` goes in front of every message (e.g. "Row 3: ").
export async function resolveAdjustLine(
  dbx: any,
  locationCode: string,
  itemSku: string,
  newQuantity: number,
  prefix = ""
): Promise<{ location: LocationWithRules; item: Item }> {
  const location = await getLocationByCode(dbx, locationCode);
  if (!location) {
    throw new AdjustmentError(`${prefix}Unknown location code "${locationCode}"`, 404);
  }
  // Loose packs only change by Adjust Packs / Unpack / Repack.
  if (location.rules.countsInPacks) {
    throw new AdjustmentError(
      `${prefix}${location.code} holds loose packs — use System Control → Adjust Packs instead`
    );
  }

  const [item] = await dbx.select().from(items).where(eq(items.sku, itemSku));
  if (!item) {
    throw new AdjustmentError(`${prefix}Unknown SKU "${itemSku}"`, 404);
  }

  // Decimals only where the product's unit allows them.
  const decimalsError = qtyDecimalsError(
    newQuantity,
    (await getItemQtyUnits(dbx, [item.id])).get(item.id),
    item.sku,
    prefix
  );
  if (decimalsError) throw new AdjustmentError(decimalsError);

  await assertSingleSkuFree(dbx, location, item, prefix);
  return { location, item };
}

// "Only 1 SKU" location types (today: RACK): refuse if a DIFFERENT item
// already has nonzero stock there — most likely the wrong SKU was entered.
// Mixed-SKU types (Floor, Outbound WH, ...) are exempt.
export async function assertSingleSkuFree(
  dbx: any,
  location: LocationWithRules,
  item: Pick<Item, "id" | "sku">,
  prefix = ""
): Promise<void> {
  if (!isSingleSku(location.rules)) return;

  const conflicting: { sku: string }[] = await dbx
    .select({ sku: items.sku })
    .from(locationStock)
    .innerJoin(items, eq(items.id, locationStock.itemId))
    .where(
      and(
        eq(locationStock.locationId, location.id),
        ne(locationStock.itemId, item.id),
        ne(locationStock.quantity, 0)
      )
    );

  if (conflicting.length > 0) {
    const skus = Array.from(new Set(conflicting.map((c) => c.sku))).join(", ");
    throw new AdjustmentError(
      `${prefix}The SKU in that rack is not the same. ${location.code} currently holds ${skus}, not ${item.sku}.`,
      409
    );
  }
}

// What an adjustment of this location + item compares against.
//   unmarkedOnly (Adjust Location on a staging location): the unmarked
//     (ecer) quantity — marked-to-SO stock is never touched.
//   otherwise: the location's plain total.
export async function getAdjustBase(
  dbx: any,
  locationId: number,
  itemId: number,
  unmarkedOnly: boolean
): Promise<{ existingId: number | null; total: number; current: number; marked: number }> {
  const [existing] = await dbx
    .select({ id: locationStock.id, quantity: locationStock.quantity })
    .from(locationStock)
    .where(and(eq(locationStock.locationId, locationId), eq(locationStock.itemId, itemId)));
  const total: number = existing?.quantity ?? 0;

  if (!unmarkedOnly) {
    return { existingId: existing?.id ?? null, total, current: total, marked: 0 };
  }

  const current = await getUnclaimedQuantity(dbx, itemId, locationId);
  const { totalMarked } = await getMarkedBreakdownForItem(dbx, itemId, locationId);
  return { existingId: existing?.id ?? null, total, current, marked: totalMarked };
}

async function setLocationTotal(
  tx: any,
  existingId: number | null,
  locationId: number,
  itemId: number,
  quantity: number
): Promise<void> {
  if (existingId) {
    await tx
      .update(locationStock)
      .set({ quantity, updatedAt: new Date() })
      .where(eq(locationStock.id, existingId));
  } else {
    await tx.insert(locationStock).values({ locationId, itemId, quantity });
  }
}

// ------------------------------------------------------------
// Writing to stock
// ------------------------------------------------------------

export type LocationAdjustResult = {
  previousQuantity: number;
  newQuantity: number;
  delta: number;
  unmarkedOnly: boolean;
  totalMarked: number;
  previousTotal: number;
  newTotal: number;
  logId: number;
};

// One Adjust Location line: stock, ledger row, and stock_adjustment_logs
// (kind LOCATION). Give `setTo` (direct adjust) or `delta` (approval).
// Run inside a transaction.
export async function applyLocationAdjustment(
  tx: any,
  input: {
    location: LocationWithRules;
    item: Pick<Item, "id" | "sku">;
    unmarkedOnly: boolean;
    setTo?: number;
    delta?: number;
    reason: string | null;
    userId: number;
  }
): Promise<LocationAdjustResult> {
  const { location, item, unmarkedOnly } = input;
  const base = await getAdjustBase(tx, location.id, item.id, unmarkedOnly);

  const delta = roundQty(input.setTo !== undefined ? input.setTo - base.current : input.delta ?? 0);
  if (delta === 0) {
    throw new AdjustmentError(
      unmarkedOnly
        ? "New quantity is the same as the current unmarked quantity"
        : "New quantity is the same as the current quantity"
    );
  }

  const newQuantity = roundQty(base.current + delta);
  if (newQuantity < 0) {
    throw new AdjustmentError(
      `${location.code} / ${item.sku}: stock is now ${base.current}${unmarkedOnly ? " unmarked" : ""}, so ${delta} would leave ${newQuantity}. Reject it and count again.`,
      409
    );
  }

  // Staging: physical total = what's still marked + the new unmarked.
  const newTotal = unmarkedOnly ? roundQty(base.marked + newQuantity) : newQuantity;
  await setLocationTotal(tx, base.existingId, location.id, item.id, newTotal);

  const [event] = await tx
    .insert(locationStockEvents)
    .values({
      // Staging: an untagged correction that nudges the unmarked pool.
      type: unmarkedOnly ? "PICKING" : "ADJUSTMENT",
      itemId: item.id,
      sourceLocationId: null,
      destinationLocationId: location.id,
      salesOrderId: null,
      quantity: delta,
      userId: input.userId,
    })
    .returning({ id: locationStockEvents.id });

  const [log] = await tx
    .insert(stockAdjustmentLogs)
    .values({
      kind: "LOCATION",
      locationId: location.id,
      itemId: item.id,
      previousQuantity: base.current,
      newQuantity,
      delta,
      unmarkedOnly,
      reason: input.reason || null,
      eventId: event.id,
      userId: input.userId,
    })
    .returning({ id: stockAdjustmentLogs.id });

  return {
    previousQuantity: base.current,
    newQuantity,
    delta,
    unmarkedOnly,
    totalMarked: base.marked,
    previousTotal: base.total,
    newTotal,
    logId: log.id,
  };
}

// The stock helpers throw plain Errors with a readable message ("Insufficient
// stock: …") — show those to the user. Database errors stay as they are.
async function withStockRules<T>(run: () => Promise<T>, prefix: string): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof Error && err.constructor === Error) {
      throw new AdjustmentError(`${prefix}${err.message}`, 409);
    }
    throw err;
  }
}

export type SingleAdjustResult = {
  previousQuantity: number;
  newQuantity: number;
  delta: number;
  logId: number;
};

// Loose packs of a SKU at a location (0 if there are none).
export async function getLoosePacks(dbx: any, locationId: number, itemId: number): Promise<number> {
  const [row] = await dbx
    .select({ loosePacks: locationStock.loosePacks })
    .from(locationStock)
    .where(and(eq(locationStock.locationId, locationId), eq(locationStock.itemId, itemId)));
  return row?.loosePacks ?? 0;
}

// One Adjust Packs line: loose packs, one ADJUSTMENT ledger row (quantity 0,
// loose_packs = the change, so carton ledgers stay untouched) and
// stock_adjustment_logs (kind PACKS, in packs). Give `setTo` (direct) or
// `delta` (approval). Run inside a transaction.
export async function applyPacksAdjustment(
  tx: any,
  input: {
    location: LocationWithRules;
    item: Pick<Item, "id" | "sku">;
    setTo?: number;
    delta?: number;
    reason: string | null;
    userId: number;
  }
): Promise<SingleAdjustResult> {
  const { location, item } = input;
  const previousQuantity = await getLoosePacks(tx, location.id, item.id);
  const delta = input.setTo !== undefined ? input.setTo - previousQuantity : input.delta ?? 0;
  if (delta === 0) {
    throw new AdjustmentError("New packs are the same as the current packs");
  }

  await withStockRules(() => adjustLoosePacks(tx, location.id, item.id, delta), `${item.sku}: `);

  const [event] = await tx
    .insert(locationStockEvents)
    .values({
      type: "ADJUSTMENT",
      itemId: item.id,
      sourceLocationId: null,
      destinationLocationId: location.id,
      quantity: 0,
      loosePacks: delta,
      userId: input.userId,
    })
    .returning({ id: locationStockEvents.id });

  const newQuantity = previousQuantity + delta;
  const [log] = await tx
    .insert(stockAdjustmentLogs)
    .values({
      kind: "PACKS",
      locationId: location.id,
      itemId: item.id,
      previousQuantity,
      newQuantity,
      delta,
      reason: input.reason || null,
      eventId: event.id,
      userId: input.userId,
    })
    .returning({ id: stockAdjustmentLogs.id });

  return { previousQuantity, newQuantity, delta, logId: log.id };
}

// Pallets made by the system rather than a production inbound — their
// "MO" isn't one, so a correction to them stays a plain ADJUSTMENT.
const NON_PRODUCTION_WORK_ORDERS = new Set(["INITIAL-STOCK", "SHIPMENT-CORRECTION"]);

// One Adjust Pallet Qty: the pallet's quantity and its own event history,
// location_stock at the pallet's location (same change), the ledger row and
// stock_adjustment_logs (kind PALLET_QTY). The ledger row carries the MO, so
// the Dashboard's Production In nets the correction into that MO. Give
// `setTo` (direct) or `delta` (approval). Run inside a transaction.
export async function applyPalletQtyAdjustment(
  tx: any,
  input: { palletId: number; setTo?: number; delta?: number; reason: string | null; userId: number }
): Promise<SingleAdjustResult & { pallet: typeof pallets.$inferSelect }> {
  const [pallet] = await tx.select().from(pallets).where(eq(pallets.id, input.palletId)).for("update");
  if (!pallet || pallet.status !== "ACTIVE") {
    throw new AdjustmentError(
      pallet ? `Pallet ${pallet.label} isn't active any more` : "This pallet no longer exists",
      409
    );
  }

  const delta = input.setTo !== undefined ? input.setTo - pallet.quantity : input.delta ?? 0;
  if (delta === 0) {
    throw new AdjustmentError("New quantity is the same as the current quantity");
  }
  const newQuantity = pallet.quantity + delta;
  if (newQuantity < 0) {
    throw new AdjustmentError(
      `Pallet ${pallet.label} now has ${pallet.quantity}, so ${delta} would leave ${newQuantity}. Reject it and count again.`,
      409
    );
  }

  const [updated] = await tx
    .update(pallets)
    .set({ quantity: newQuantity, updatedAt: new Date() })
    .where(eq(pallets.id, pallet.id))
    .returning();

  await tx.insert(palletEvents).values({
    palletId: pallet.id,
    type: "ADJUSTMENT",
    locationId: pallet.locationId,
    userId: input.userId,
    quantity: delta,
  });

  // location_stock is what drives the live number.
  await withStockRules(
    () => adjustLocationStock(tx, pallet.locationId, pallet.itemId, delta),
    `Pallet ${pallet.label}: `
  );

  const [event] = await tx
    .insert(locationStockEvents)
    .values({
      type: "ADJUSTMENT",
      itemId: pallet.itemId,
      sourceLocationId: null,
      destinationLocationId: pallet.locationId,
      quantity: delta,
      userId: input.userId,
      workOrderNumber: NON_PRODUCTION_WORK_ORDERS.has(pallet.workOrderNumber) ? null : pallet.workOrderNumber,
    })
    .returning({ id: locationStockEvents.id });

  const [log] = await tx
    .insert(stockAdjustmentLogs)
    .values({
      kind: "PALLET_QTY",
      locationId: pallet.locationId,
      itemId: pallet.itemId,
      palletLabel: pallet.label,
      workOrderNumber: pallet.workOrderNumber,
      previousQuantity: pallet.quantity,
      newQuantity,
      delta,
      reason: input.reason || null,
      eventId: event.id,
      userId: input.userId,
    })
    .returning({ id: stockAdjustmentLogs.id });

  return { previousQuantity: pallet.quantity, newQuantity, delta, logId: log.id, pallet: updated };
}

export type BulkLineInput = {
  location: LocationWithRules;
  item: Pick<Item, "id" | "sku">;
  setTo?: number;
  delta?: number;
};

export type BulkLineResult = {
  index: number; // position in the input
  locationCode: string;
  itemSku: string;
  previousQuantity: number;
  newQuantity: number;
  delta: number;
};

// One Adjust Bulk batch: a bulk_adjustments row ("BULK-<id>") and, for every
// line that changes something, stock + ledger row + bulk_adjustment_lines.
// Lines run in order, so with `setTo` a repeated location + SKU ends at its
// last value. Plain location totals (no marked / unmarked split), as before.
// Run inside a transaction.
export async function applyBulkAdjustment(
  tx: any,
  input: { lines: BulkLineInput[]; description: string | null; userId: number }
): Promise<{ bulkAdjustmentId: number; adjustmentCode: string; lines: BulkLineResult[]; skippedCount: number }> {
  const [created] = await tx
    .insert(bulkAdjustments)
    .values({
      adjustmentCode: "PENDING",
      source: "SCAN",
      description: input.description || null,
      userId: input.userId,
    })
    .returning();

  const adjustmentCode = `BULK-${String(created.id).padStart(2, "0")}`;
  await tx.update(bulkAdjustments).set({ adjustmentCode }).where(eq(bulkAdjustments.id, created.id));

  const applied: BulkLineResult[] = [];
  let skippedCount = 0;

  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i];
    const base = await getAdjustBase(tx, line.location.id, line.item.id, false);
    const delta = roundQty(line.setTo !== undefined ? line.setTo - base.current : line.delta ?? 0);

    if (delta === 0) {
      skippedCount++;
      continue;
    }

    const newQuantity = roundQty(base.current + delta);
    if (newQuantity < 0) {
      throw new AdjustmentError(
        `${line.location.code} / ${line.item.sku}: stock is now ${base.current}, so ${delta} would leave ${newQuantity}. Reject it and count again.`,
        409
      );
    }

    await setLocationTotal(tx, base.existingId, line.location.id, line.item.id, newQuantity);

    await tx.insert(locationStockEvents).values({
      type: "ADJUSTMENT",
      itemId: line.item.id,
      sourceLocationId: null,
      destinationLocationId: line.location.id,
      quantity: delta,
      userId: input.userId,
      bulkAdjustmentId: created.id,
    });

    await tx.insert(bulkAdjustmentLines).values({
      bulkAdjustmentId: created.id,
      locationId: line.location.id,
      itemId: line.item.id,
      previousQuantity: base.current,
      newQuantity,
      delta,
    });

    applied.push({
      index: i,
      locationCode: line.location.code,
      itemSku: line.item.sku,
      previousQuantity: base.current,
      newQuantity,
      delta,
    });
  }

  await tx.update(bulkAdjustments).set({ lineCount: applied.length }).where(eq(bulkAdjustments.id, created.id));

  return { bulkAdjustmentId: created.id, adjustmentCode, lines: applied, skippedCount };
}

// ------------------------------------------------------------
// Requests
// ------------------------------------------------------------

export type RequestLineInput = {
  locationId: number;
  itemId: number;
  systemQuantity: number;
  requestedQuantity: number;
  delta: number;
  unmarkedOnly: boolean;
  palletId?: number;
  palletLabel?: string;
};

export type AdjustmentRequestKind = "LOCATION" | "BULK" | "PACKS" | "PALLET_QTY";

// Adjust Packs / Adjust Pallet Qty: one pending request at a time for the
// same packs or pallet. Each approval applies a difference, so approving the
// same correction submitted twice would apply it twice.
export async function assertNoPendingRequest(
  target: { kind: "PACKS"; locationId: number; itemId: number } | { kind: "PALLET_QTY"; palletId: number }
): Promise<void> {
  const where: SQL[] = [eq(adjustmentRequests.status, "PENDING"), eq(adjustmentRequests.kind, target.kind)];
  if (target.kind === "PALLET_QTY") {
    where.push(eq(adjustmentRequestLines.palletId, target.palletId));
  } else {
    where.push(eq(adjustmentRequestLines.locationId, target.locationId));
    where.push(eq(adjustmentRequestLines.itemId, target.itemId));
  }
  const [open] = await db
    .select({ requestCode: adjustmentRequests.requestCode })
    .from(adjustmentRequestLines)
    .innerJoin(adjustmentRequests, eq(adjustmentRequests.id, adjustmentRequestLines.requestId))
    .where(and(...where))
    .limit(1);
  if (open) {
    throw new AdjustmentError(
      `${open.requestCode} is already waiting for approval for this ${target.kind === "PACKS" ? "SKU's packs" : "pallet"} — it has to be approved, rejected or cancelled first`,
      409
    );
  }
}

export async function createAdjustmentRequest(input: {
  kind: AdjustmentRequestKind;
  note: string | null;
  userId: number;
  lines: RequestLineInput[];
}): Promise<{ id: number; requestCode: string }> {
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(adjustmentRequests)
      .values({
        requestCode: `PENDING-${Date.now()}-${Math.random()}`,
        kind: input.kind,
        note: input.note || null,
        lineCount: input.lines.length,
        requestedBy: input.userId,
      })
      .returning({ id: adjustmentRequests.id });

    const requestCode = `AR-${String(created.id).padStart(4, "0")}`;
    await tx.update(adjustmentRequests).set({ requestCode }).where(eq(adjustmentRequests.id, created.id));

    await tx.insert(adjustmentRequestLines).values(input.lines.map((l) => ({ ...l, requestId: created.id })));

    return { id: created.id, requestCode };
  });
}

export async function approveAdjustmentRequest(
  requestId: number,
  reviewerId: number,
  reviewNote: string | null
): Promise<{ requestCode: string; adjustmentCode: string | null; changedLines: number }> {
  return db.transaction(async (tx) => {
    // Claim it first: a second approve / reject of the same request finds
    // nothing PENDING and stops here.
    const [request] = await tx
      .update(adjustmentRequests)
      .set({ status: "APPROVED", reviewedBy: reviewerId, reviewedAt: new Date(), reviewNote: reviewNote || null })
      .where(and(eq(adjustmentRequests.id, requestId), eq(adjustmentRequests.status, "PENDING")))
      .returning();
    if (!request) {
      throw new AdjustmentError("This request isn't pending any more — refresh the list", 409);
    }

    const lines = await tx
      .select()
      .from(adjustmentRequestLines)
      .where(eq(adjustmentRequestLines.requestId, requestId))
      .orderBy(asc(adjustmentRequestLines.id));

    // Credited to the requester, as if they'd applied it themselves.
    const userId = request.requestedBy;

    // The pallet decides the location and SKU, so there's nothing else to
    // re-check: it's applied wherever the pallet is now.
    if (request.kind === "PALLET_QTY") {
      for (const line of lines) {
        if (line.palletId === null) throw new AdjustmentError("This pallet no longer exists", 409);
        const result = await applyPalletQtyAdjustment(tx, {
          palletId: line.palletId,
          delta: line.delta,
          reason: request.note,
          userId,
        });
        await tx
          .update(adjustmentRequestLines)
          .set({
            locationId: result.pallet.locationId,
            appliedPrevious: result.previousQuantity,
            appliedNew: result.newQuantity,
            stockAdjustmentLogId: result.logId,
          })
          .where(eq(adjustmentRequestLines.id, line.id));
      }
      return { requestCode: request.requestCode, adjustmentCode: null, changedLines: lines.length };
    }

    const itemRows: Item[] = lines.length
      ? await tx.select().from(items).where(inArray(items.id, Array.from(new Set(lines.map((l) => l.itemId)))))
      : [];
    const itemById = new Map(itemRows.map((i) => [i.id, i]));

    // Re-check every line against today's locations: the rack may hold
    // another SKU by now, or the location type may have changed.
    const resolved: { line: (typeof lines)[number]; location: LocationWithRules; item: Item }[] = [];
    for (const line of lines) {
      const location = await getLocationById(tx, line.locationId);
      const item = itemById.get(line.itemId);
      if (!location || !item) throw new AdjustmentError("A location or SKU in this request no longer exists", 409);
      if (request.kind === "PACKS") {
        if (!location.rules.countsInPacks) {
          throw new AdjustmentError(`${location.code} doesn't hold loose packs any more — reject this request`, 409);
        }
        resolved.push({ line, location, item });
        continue;
      }
      if (location.rules.countsInPacks) {
        throw new AdjustmentError(`${location.code} holds loose packs now — reject this request`, 409);
      }
      await assertSingleSkuFree(tx, location, item, `${location.code}: `);
      resolved.push({ line, location, item });
    }

    if (request.kind === "PACKS") {
      for (const { line, location, item } of resolved) {
        const result = await applyPacksAdjustment(tx, {
          location,
          item,
          delta: line.delta,
          reason: request.note,
          userId,
        });
        await tx
          .update(adjustmentRequestLines)
          .set({
            appliedPrevious: result.previousQuantity,
            appliedNew: result.newQuantity,
            stockAdjustmentLogId: result.logId,
          })
          .where(eq(adjustmentRequestLines.id, line.id));
      }
      return { requestCode: request.requestCode, adjustmentCode: null, changedLines: resolved.length };
    }

    if (request.kind === "LOCATION") {
      for (const { line, location, item } of resolved) {
        const result = await applyLocationAdjustment(tx, {
          location,
          item,
          unmarkedOnly: line.unmarkedOnly,
          delta: line.delta,
          reason: request.note,
          userId,
        });
        await tx
          .update(adjustmentRequestLines)
          .set({
            appliedPrevious: result.previousQuantity,
            appliedNew: result.newQuantity,
            stockAdjustmentLogId: result.logId,
          })
          .where(eq(adjustmentRequestLines.id, line.id));
      }
      return { requestCode: request.requestCode, adjustmentCode: null, changedLines: resolved.length };
    }

    const bulk = await applyBulkAdjustment(tx, {
      lines: resolved.map(({ line, location, item }) => ({ location, item, delta: line.delta })),
      description: request.note,
      userId,
    });
    for (const applied of bulk.lines) {
      await tx
        .update(adjustmentRequestLines)
        .set({ appliedPrevious: applied.previousQuantity, appliedNew: applied.newQuantity })
        .where(eq(adjustmentRequestLines.id, resolved[applied.index].line.id));
    }
    await tx
      .update(adjustmentRequests)
      .set({ bulkAdjustmentId: bulk.bulkAdjustmentId })
      .where(eq(adjustmentRequests.id, requestId));

    return { requestCode: request.requestCode, adjustmentCode: bulk.adjustmentCode, changedLines: bulk.lines.length };
  });
}

// Reject (an approver) or cancel (the requester). Nothing touches stock.
export async function closeAdjustmentRequest(
  requestId: number,
  status: "REJECTED" | "CANCELLED",
  userId: number,
  reviewNote: string | null,
  onlyRequestedBy?: number
): Promise<string> {
  const where: SQL[] = [eq(adjustmentRequests.id, requestId), eq(adjustmentRequests.status, "PENDING")];
  if (onlyRequestedBy !== undefined) where.push(eq(adjustmentRequests.requestedBy, onlyRequestedBy));

  const [row] = await db
    .update(adjustmentRequests)
    .set({ status, reviewedBy: userId, reviewedAt: new Date(), reviewNote: reviewNote || null })
    .where(and(...where))
    .returning({ requestCode: adjustmentRequests.requestCode });

  if (!row) {
    throw new AdjustmentError(
      onlyRequestedBy !== undefined
        ? "Only your own pending requests can be cancelled — refresh the list"
        : "This request isn't pending any more — refresh the list",
      409
    );
  }
  return row.requestCode;
}

// ------------------------------------------------------------
// Listing
// ------------------------------------------------------------

export type AdjustmentRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type AdjustmentRequestLineRow = {
  locationCode: string;
  itemSku: string;
  itemName: string | null;
  palletLabel: string | null; // PALLET_QTY only
  systemQuantity: number;
  requestedQuantity: number;
  delta: number;
  unmarkedOnly: boolean;
  // PENDING only: the stock now, and what approving would leave.
  currentQuantity: number | null;
  afterApproval: number | null;
  appliedPrevious: number | null;
  appliedNew: number | null;
};

export type AdjustmentRequestRow = {
  id: number;
  requestCode: string;
  kind: AdjustmentRequestKind;
  status: AdjustmentRequestStatus;
  note: string | null;
  lineCount: number;
  requestedBy: number;
  requestedByName: string | null;
  requestedAt: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  adjustmentCode: string | null;
  lines: AdjustmentRequestLineRow[];
};

// What a pending line would be applied to right now: the pallet's quantity,
// the loose packs, or the location's stock. Null if the pallet is gone.
async function getCurrentForLine(
  kind: AdjustmentRequestKind,
  line: typeof adjustmentRequestLines.$inferSelect
): Promise<number | null> {
  if (kind === "PALLET_QTY") {
    if (line.palletId === null) return null;
    const [pallet] = await db
      .select({ quantity: pallets.quantity, status: pallets.status })
      .from(pallets)
      .where(eq(pallets.id, line.palletId));
    return pallet?.status === "ACTIVE" ? pallet.quantity : null;
  }
  if (kind === "PACKS") return getLoosePacks(db, line.locationId, line.itemId);
  return (await getAdjustBase(db, line.locationId, line.itemId, line.unmarkedOnly)).current;
}

export async function countPendingRequests(onlyRequestedBy?: number): Promise<number> {
  const where: SQL[] = [eq(adjustmentRequests.status, "PENDING")];
  if (onlyRequestedBy !== undefined) where.push(eq(adjustmentRequests.requestedBy, onlyRequestedBy));
  const [row] = await db.select({ n: count() }).from(adjustmentRequests).where(and(...where));
  return Number(row?.n ?? 0);
}

export async function listAdjustmentRequests(opts: {
  status: AdjustmentRequestStatus | null; // null = every status
  onlyRequestedBy?: number;
  limit: number;
}): Promise<{ rows: AdjustmentRequestRow[]; hasMore: boolean }> {
  const where: SQL[] = [];
  if (opts.status) where.push(eq(adjustmentRequests.status, opts.status));
  if (opts.onlyRequestedBy !== undefined) where.push(eq(adjustmentRequests.requestedBy, opts.onlyRequestedBy));

  const requests = await db
    .select({ request: adjustmentRequests, adjustmentCode: bulkAdjustments.adjustmentCode })
    .from(adjustmentRequests)
    .leftJoin(bulkAdjustments, eq(bulkAdjustments.id, adjustmentRequests.bulkAdjustmentId))
    .where(where.length ? and(...where) : undefined)
    // Pending: oldest first (the queue). Otherwise newest first.
    .orderBy(
      opts.status === "PENDING" ? asc(adjustmentRequests.requestedAt) : desc(adjustmentRequests.requestedAt),
      desc(adjustmentRequests.id)
    )
    .limit(opts.limit + 1);

  const page = requests.slice(0, opts.limit);
  if (page.length === 0) return { rows: [], hasMore: false };

  const requestIds = page.map((r) => r.request.id);
  const lineRows = await db
    .select({
      line: adjustmentRequestLines,
      locationCode: locations.code,
      itemSku: items.sku,
      itemName: items.name,
    })
    .from(adjustmentRequestLines)
    .innerJoin(locations, eq(locations.id, adjustmentRequestLines.locationId))
    .innerJoin(items, eq(items.id, adjustmentRequestLines.itemId))
    .where(inArray(adjustmentRequestLines.requestId, requestIds))
    .orderBy(asc(adjustmentRequestLines.id));

  const userIds = Array.from(
    new Set(page.flatMap((r) => [r.request.requestedBy, r.request.reviewedBy]).filter((id): id is number => id !== null))
  );
  const userRows = await db.select({ id: users.id, username: users.username }).from(users).where(inArray(users.id, userIds));
  const usernameById = new Map(userRows.map((u) => [u.id, u.username]));

  const requestById = new Map(page.map((r) => [r.request.id, r.request]));
  const linesByRequest = new Map<number, AdjustmentRequestLineRow[]>();
  for (const r of lineRows) {
    const request = requestById.get(r.line.requestId);
    const current = request?.status === "PENDING" ? await getCurrentForLine(request.kind, r.line) : null;
    const list = linesByRequest.get(r.line.requestId) ?? [];
    list.push({
      locationCode: r.locationCode,
      itemSku: r.itemSku,
      itemName: r.itemName,
      palletLabel: r.line.palletLabel,
      systemQuantity: r.line.systemQuantity,
      requestedQuantity: r.line.requestedQuantity,
      delta: r.line.delta,
      unmarkedOnly: r.line.unmarkedOnly,
      currentQuantity: current,
      afterApproval: current === null ? null : roundQty(current + r.line.delta),
      appliedPrevious: r.line.appliedPrevious,
      appliedNew: r.line.appliedNew,
    });
    linesByRequest.set(r.line.requestId, list);
  }

  return {
    rows: page.map(({ request: r, adjustmentCode }) => ({
      id: r.id,
      requestCode: r.requestCode,
      kind: r.kind,
      status: r.status,
      note: r.note,
      lineCount: r.lineCount,
      requestedBy: r.requestedBy,
      requestedByName: usernameById.get(r.requestedBy) ?? null,
      requestedAt: r.requestedAt.toISOString(),
      reviewedByName: r.reviewedBy ? usernameById.get(r.reviewedBy) ?? null : null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      reviewNote: r.reviewNote,
      adjustmentCode,
      lines: linesByRequest.get(r.id) ?? [],
    })),
    hasMore: requests.length > opts.limit,
  };
}
