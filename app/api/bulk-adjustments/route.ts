import { NextRequest, NextResponse } from "next/server";
import { roundQty } from "@/lib/uom";
import { db } from "@/lib/db";
import { adjustmentRequests, bulkAdjustments, users } from "@/db/schema";
import { eq, desc, inArray } from "drizzle-orm";
import { getSession } from "@/lib/auth";
import { denyUnlessAllowed } from "@/lib/pagePermissions";
import {
  adjustmentErrorResponse,
  applyBulkAdjustment,
  createAdjustmentRequest,
  getAdjustBase,
  needsApproval,
  resolveAdjustLine,
  type BulkLineInput,
  type RequestLineInput,
} from "@/lib/adjustments";

function sanitize(input: string): string {
  return input.replace(/\0/g, "").trim();
}

type IncomingLine = { locationCode: string; itemSku: string; newQuantity: number };

// GET /api/bulk-adjustments — list every bulk adjustment ever created
// (from the Scan page's Adjust Bulk tab, or attached to a Stock Opname
// confirmation), newest first. Used both to render the list on the Adjust
// Bulk tab and to populate the "Bulk Adjustment ID" picker on the Stock
// Opname confirm popup. Pending (not yet approved) bulk adjustments aren't
// here — they're adjustment_requests until approved.
export async function GET() {
  const rows = await db
    .select({
      id: bulkAdjustments.id,
      adjustmentCode: bulkAdjustments.adjustmentCode,
      source: bulkAdjustments.source,
      description: bulkAdjustments.description,
      opnameNumber: bulkAdjustments.opnameNumber,
      lineCount: bulkAdjustments.lineCount,
      createdAt: bulkAdjustments.createdAt,
      userId: bulkAdjustments.userId,
      requestCode: adjustmentRequests.requestCode,
      approvedById: adjustmentRequests.reviewedBy,
    })
    .from(bulkAdjustments)
    .leftJoin(adjustmentRequests, eq(adjustmentRequests.bulkAdjustmentId, bulkAdjustments.id))
    .orderBy(desc(bulkAdjustments.createdAt));

  const userIds = Array.from(
    new Set(rows.flatMap((r) => [r.userId, r.approvedById]).filter((id): id is number => id !== null))
  );
  const userRows = userIds.length > 0 ? await db.select().from(users).where(inArray(users.id, userIds)) : [];
  const usernameById = new Map(userRows.map((u) => [u.id, u.username]));

  return NextResponse.json(
    rows.map(({ approvedById, ...r }) => ({
      ...r,
      username: usernameById.get(r.userId) ?? null,
      approvedBy: approvedById ? usernameById.get(approvedById) ?? null : null,
    }))
  );
}

// POST /api/bulk-adjustments
// body: { lines: [{ locationCode, itemSku, newQuantity }], description } — description is required.
//
// The bulk counterpart to /api/location-stock/adjust: instead of one
// location+SKU pair, takes a whole batch at once. Every row directly
// REPLACES whatever's currently recorded for that (location, SKU) pair —
// same "set to X" semantics as the single-row Adjust tab, not a delta —
// and the whole batch is logged together under one generated Adjustment
// ID (bulk_adjustments), so every resulting ADJUSTMENT event can be
// traced back to exactly which bulk submission produced it.
//
// Every line is resolved and validated BEFORE anything is written, so a
// bad row (unknown location/SKU, a second SKU in a 1-SKU location) fails
// the entire batch rather than leaving it partially applied.
//
// Approval (lib/adjustments.ts): if this user's adjustments need approval,
// nothing changes yet — the rows that differ from current stock are saved
// as one PENDING request (a repeated location + SKU counts once, at its
// last value) and the response is 202 { pending: true, requestCode, ... }.
// If every row already matches, there's nothing to approve and it's applied
// as an empty BULK like before (so it can still be linked to an opname).
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const denied = await denyUnlessAllowed(session, "scan.adjustBulk");
  if (denied) return denied;

  const body = await req.json();
  const description = sanitize(body.description ?? "");
  const rawLines: IncomingLine[] = Array.isArray(body.lines) ? body.lines : [];

  if (rawLines.length === 0) {
    return NextResponse.json({ error: "At least one line is required" }, { status: 400 });
  }
  if (!description) {
    return NextResponse.json({ error: "A description / reason is required" }, { status: 400 });
  }

  try {
    const resolved: (BulkLineInput & { setTo: number })[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const raw = rawLines[i];
      const locationCode = sanitize(raw.locationCode ?? "");
      const itemSku = sanitize(raw.itemSku ?? "");
      const newQuantity = Number(raw.newQuantity);

      if (!locationCode || !itemSku || Number.isNaN(newQuantity) || newQuantity < 0) {
        return NextResponse.json(
          { error: `Row ${i + 1}: locationCode, itemSku, and a non-negative newQuantity are required` },
          { status: 400 }
        );
      }

      const { location, item } = await resolveAdjustLine(db, locationCode, itemSku, newQuantity, `Row ${i + 1}: `);
      resolved.push({ location, item, setTo: newQuantity });
    }

    if (await needsApproval(session.userId)) {
      // Last row wins for a repeated location + SKU, as when applied in order.
      const byKey = new Map<string, (typeof resolved)[number]>();
      for (const line of resolved) {
        const key = `${line.location.id}:${line.item.id}`;
        byKey.delete(key);
        byKey.set(key, line);
      }

      const requestLines: RequestLineInput[] = [];
      for (const line of byKey.values()) {
        const base = await getAdjustBase(db, line.location.id, line.item.id, false);
        const delta = roundQty(line.setTo - base.current);
        if (delta === 0) continue;
        requestLines.push({
          locationId: line.location.id,
          itemId: line.item.id,
          systemQuantity: base.current,
          requestedQuantity: line.setTo,
          delta,
          unmarkedOnly: false,
        });
      }

      if (requestLines.length > 0) {
        const request = await createAdjustmentRequest({
          kind: "BULK",
          note: description || null,
          userId: session.userId,
          lines: requestLines,
        });
        return NextResponse.json(
          {
            pending: true,
            requestCode: request.requestCode,
            description: description || undefined,
            lineCount: requestLines.length,
            skippedCount: rawLines.length - requestLines.length,
          },
          { status: 202 }
        );
      }
    }

    const result = await db.transaction((tx) =>
      applyBulkAdjustment(tx, { lines: resolved, description: description || null, userId: session.userId })
    );

    return NextResponse.json({
      pending: false,
      adjustmentCode: result.adjustmentCode,
      description: description || undefined,
      appliedCount: result.lines.length,
      skippedCount: result.skippedCount,
      lines: result.lines.map((l) => ({
        locationCode: l.locationCode,
        itemSku: l.itemSku,
        previousQuantity: l.previousQuantity,
        newQuantity: l.newQuantity,
        delta: l.delta,
      })),
    });
  } catch (err) {
    return adjustmentErrorResponse(err);
  }
}
