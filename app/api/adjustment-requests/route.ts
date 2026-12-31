import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPageAccess } from "@/lib/pagePermissions";
import { canDo } from "@/lib/pages";
import {
  canRequestAdjustments,
  countPendingRequests,
  listAdjustmentRequests,
  type AdjustmentRequestStatus,
} from "@/lib/adjustments";

// GET /api/adjustment-requests?status=PENDING|APPROVED|REJECTED|CANCELLED|ALL&limit=
//   → { rows, hasMore, pendingCount, canApprove, userId }
// System Control → Approvals. Approvers (Manager, or "Approve adjustments" on
// /permissions) see everyone's requests; anyone else with an Adjust tab
// (Adjust, Bulk Adjust, Adjust Packs, Adjust Pallet Qty) sees only their own. pendingCount is the tab's badge.

const STATUSES = new Set<AdjustmentRequestStatus>(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]);
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const access = await getPageAccess(session.userId);
  const canApprove = canDo(access, "scan.approveAdjustments");
  const canRequest = canRequestAdjustments(access);
  if (!canApprove && !canRequest) {
    return NextResponse.json({ error: "Your role doesn't have permission for: Approve adjustments" }, { status: 403 });
  }

  const rawStatus = (req.nextUrl.searchParams.get("status") ?? "PENDING").toUpperCase();
  const status = rawStatus === "ALL" ? null : (rawStatus as AdjustmentRequestStatus);
  if (status !== null && !STATUSES.has(status)) {
    return NextResponse.json({ error: "status must be PENDING, APPROVED, REJECTED, CANCELLED or ALL" }, { status: 400 });
  }

  const rawLimit = Number(req.nextUrl.searchParams.get("limit"));
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, MAX_LIMIT) : DEFAULT_LIMIT;
  const onlyRequestedBy = canApprove ? undefined : session.userId;

  const [list, pendingCount] = await Promise.all([
    listAdjustmentRequests({ status, onlyRequestedBy, limit }),
    countPendingRequests(onlyRequestedBy),
  ]);

  return NextResponse.json({ ...list, pendingCount, canApprove, userId: session.userId });
}
