import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pallets } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { denyUnlessAllowed } from "@/lib/pagePermissions";
import { normalizeLabel } from "@/lib/labelNormalize";
import {
  adjustmentErrorResponse,
  applyPalletQtyAdjustment,
  assertNoPendingRequest,
  createAdjustmentRequest,
  needsApproval,
} from "@/lib/adjustments";

function sanitize(input: unknown): string {
  return String(input ?? "").replace(/\0/g, "").trim();
}

// PATCH /api/pallets/correct-quantity
// body: { label, newQuantity, reason } — reason is required.
//
// Corrects a specific, individually-tracked pallet's recorded quantity —
// for fixing a mistaken entry made during Inbound. Keeps location_stock in
// sync by applying the same delta, and logs the correction in the pallet's
// own event history, the v2 location event log (with the pallet's MO, so the
// Dashboard's Production In nets it into that MO) and stock_adjustment_logs
// (the history list under System Control → Adjust Pallet Qty). All of that
// is applyPalletQtyAdjustment in lib/adjustments.ts.
//
// Approval (lib/adjustments.ts): if this user's adjustments need approval,
// nothing changes yet — it's saved as a PENDING request and the response is
// 202 { pending: true, requestCode, ... }.
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const denied = await denyUnlessAllowed(session, "scan.correctQty");
  if (denied) return denied;

  const body = await req.json();
  const rawLabel = sanitize(body.label);
  const reason = sanitize(body.reason);
  const hasQuantity = body.newQuantity !== undefined && body.newQuantity !== null && body.newQuantity !== "";
  const newQuantity = Number(body.newQuantity);

  // Pallet quantities are whole numbers.
  if (!rawLabel || !hasQuantity || !Number.isInteger(newQuantity) || newQuantity < 0) {
    return NextResponse.json(
      { error: "A label and a whole quantity (0 or more) are required" },
      { status: 400 }
    );
  }
  if (!reason) {
    return NextResponse.json({ error: "A reason is required" }, { status: 400 });
  }

  const label = await normalizeLabel(db, rawLabel);

  const [pallet] = await db
    .select()
    .from(pallets)
    .where(and(eq(pallets.label, label), eq(pallets.status, "ACTIVE")));

  if (!pallet) {
    return NextResponse.json(
      { error: "No active pallet found with that label" },
      { status: 404 }
    );
  }

  try {
    if (await needsApproval(session.userId)) {
      const delta = newQuantity - pallet.quantity;
      if (delta === 0) {
        return NextResponse.json({ error: "New quantity is the same as the current quantity" }, { status: 400 });
      }
      await assertNoPendingRequest({ kind: "PALLET_QTY", palletId: pallet.id });

      const request = await createAdjustmentRequest({
        kind: "PALLET_QTY",
        note: reason,
        userId: session.userId,
        lines: [
          {
            locationId: pallet.locationId,
            itemId: pallet.itemId,
            systemQuantity: pallet.quantity,
            requestedQuantity: newQuantity,
            delta,
            unmarkedOnly: false,
            palletId: pallet.id,
            palletLabel: pallet.label,
          },
        ],
      });

      return NextResponse.json(
        {
          pending: true,
          requestCode: request.requestCode,
          label: pallet.label,
          previousQuantity: pallet.quantity,
          quantity: newQuantity,
          delta,
          reason,
        },
        { status: 202 }
      );
    }

    const result = await db.transaction((tx) =>
      applyPalletQtyAdjustment(tx, { palletId: pallet.id, setTo: newQuantity, reason, userId: session.userId })
    );

    return NextResponse.json({
      ...result.pallet,
      pending: false,
      previousQuantity: result.previousQuantity,
      delta: result.delta,
      reason,
    });
  } catch (err) {
    return adjustmentErrorResponse(err);
  }
}
