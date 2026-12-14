import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { denyUnlessAllowed } from "@/lib/pagePermissions";
import {
  adjustmentErrorResponse,
  applyLocationAdjustment,
  createAdjustmentRequest,
  getAdjustBase,
  needsApproval,
  resolveAdjustLine,
} from "@/lib/adjustments";
import { roundQty } from "@/lib/uom";

function sanitize(input: string): string {
  return input.replace(/\0/g, "").trim();
}

// PATCH /api/location-stock/adjust
// body: { locationCode, itemSku, newQuantity, reason } — reason is required.
//
// For staging locations (today OUTBOUND_WH) specifically, per location:
// newQuantity means "how much is actually unclaimed/ecer" — NOT the grand
// total. Reserved (marked-to-SO) stock is left completely untouched; the
// physical total is then recalculated as (current marked) + (new
// unmarked), so reserved stock is never silently absorbed or created by a
// generic count correction.
//
// For every other location, newQuantity is the plain grand total, same as
// before — there's no marked/unmarked concept anywhere else.
//
// Every successful adjustment is also written to stock_adjustment_logs
// (kind LOCATION) — the history list under System Control → Adjust Location.
//
// Single-SKU safety check, for "Only 1 SKU" location types (today: RACK):
// if the location already has a DIFFERENT item with nonzero stock
// recorded, the adjustment is blocked entirely rather than letting two
// different SKUs both show quantity there — that's very likely a sign the
// wrong SKU was entered. Mixed-SKU types (Floor, Outbound WH, ...) are
// exempt, since they're expected to hold multiple SKUs at once.
//
// Approval (lib/adjustments.ts): if this user's adjustments need approval,
// nothing changes yet — it's saved as a PENDING request and the response is
// 202 { pending: true, requestCode, ... }. Otherwise it's applied now and
// the response is { pending: false, previousQuantity, newQuantity, delta, ... }.
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const denied = await denyUnlessAllowed(session, "scan.adjustLocation");
  if (denied) return denied;

  const body = await req.json();
  const locationCode = sanitize(body.locationCode ?? "");
  const itemSku = sanitize(body.itemSku ?? "");
  const reason = sanitize(body.reason ?? "");
  const newQuantity = Number(body.newQuantity);

  if (!locationCode || !itemSku || body.newQuantity === undefined || Number.isNaN(newQuantity) || newQuantity < 0) {
    return NextResponse.json(
      { error: "locationCode, itemSku, and a non-negative newQuantity are required" },
      { status: 400 }
    );
  }

  if (!reason) {
    return NextResponse.json({ error: "A reason is required" }, { status: 400 });
  }

  try {
    const { location, item } = await resolveAdjustLine(db, locationCode, itemSku, newQuantity);
    const unmarkedOnly = location.isStaging;

    if (await needsApproval(session.userId)) {
      const base = await getAdjustBase(db, location.id, item.id, unmarkedOnly);
      const delta = roundQty(newQuantity - base.current);
      if (delta === 0) {
        return NextResponse.json(
          {
            error: unmarkedOnly
              ? "New quantity is the same as the current unmarked quantity"
              : "New quantity is the same as the current quantity",
          },
          { status: 400 }
        );
      }

      const request = await createAdjustmentRequest({
        kind: "LOCATION",
        note: reason || null,
        userId: session.userId,
        lines: [
          {
            locationId: location.id,
            itemId: item.id,
            systemQuantity: base.current,
            requestedQuantity: newQuantity,
            delta,
            unmarkedOnly,
          },
        ],
      });

      return NextResponse.json(
        {
          pending: true,
          requestCode: request.requestCode,
          locationCode: location.code,
          itemSku: item.sku,
          previousQuantity: base.current,
          newQuantity,
          delta,
          unmarkedOnly,
          reason: reason || undefined,
        },
        { status: 202 }
      );
    }

    const result = await db.transaction((tx) =>
      applyLocationAdjustment(tx, {
        location,
        item,
        unmarkedOnly,
        setTo: newQuantity,
        reason: reason || null,
        userId: session.userId,
      })
    );

    return NextResponse.json({
      pending: false,
      locationCode: location.code,
      itemSku: item.sku,
      previousQuantity: result.previousQuantity,
      newQuantity: result.newQuantity,
      delta: result.delta,
      unmarkedOnly,
      // Staging only: the physical totals around the unmarked change.
      ...(unmarkedOnly
        ? {
            previousUnmarked: result.previousQuantity,
            newUnmarked: result.newQuantity,
            totalMarked: result.totalMarked,
            previousTotal: result.previousTotal,
            newTotal: result.newTotal,
          }
        : {}),
      reason: reason || undefined,
    });
  } catch (err) {
    return adjustmentErrorResponse(err);
  }
}
