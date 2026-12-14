import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { adjustmentErrorResponse, closeAdjustmentRequest } from "@/lib/adjustments";

// POST /api/adjustment-requests/:id/cancel
// The requester withdraws their own PENDING request. Stock isn't touched.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const requestId = Number((await params).id);
  if (!Number.isInteger(requestId)) {
    return NextResponse.json({ error: "Invalid request id" }, { status: 400 });
  }

  try {
    const requestCode = await closeAdjustmentRequest(
      requestId,
      "CANCELLED",
      session.userId,
      null,
      session.userId
    );
    return NextResponse.json({ requestCode });
  } catch (err) {
    return adjustmentErrorResponse(err);
  }
}
