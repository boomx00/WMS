import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { denyUnlessAllowed } from "@/lib/pagePermissions";
import { adjustmentErrorResponse, closeAdjustmentRequest } from "@/lib/adjustments";

// POST /api/adjustment-requests/:id/reject
// body: { note? } — why, shown to the requester. Stock isn't touched.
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
    const requestCode = await closeAdjustmentRequest(requestId, "REJECTED", session.userId, note || null);
    return NextResponse.json({ requestCode });
  } catch (err) {
    return adjustmentErrorResponse(err);
  }
}
