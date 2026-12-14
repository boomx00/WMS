import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { denyUnlessAllowed } from "@/lib/pagePermissions";
import { adjustmentErrorResponse, approveAdjustmentRequest } from "@/lib/adjustments";

// POST /api/adjustment-requests/:id/approve
// body: { note? }
// Applies a PENDING request to stock (lib/adjustments.ts) — each line's delta
// on top of the stock as it is now. All lines or none: if any line would go
// below 0, or a rack now holds another SKU, nothing is applied (409).
// Covered by the Operations Freeze (lib/operationsFreeze.ts).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const denied = await denyUnlessAllowed(session, "scan.approveAdjustments", { webOnly: false });
  if (denied) return denied;

  const requestId = Number((await params).id);
  if (!Number.isInteger(requestId)) {
    return NextResponse.json({ error: "Invalid request id" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const note = String(body.note ?? "").replace(/\0/g, "").trim();

  try {
    const result = await approveAdjustmentRequest(requestId, session.userId, note || null);
    return NextResponse.json(result);
  } catch (err) {
    return adjustmentErrorResponse(err);
  }
}
