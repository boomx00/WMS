"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import type { AdjustmentRequestRow, AdjustmentRequestStatus } from "@/lib/adjustments";

// System Control → Approvals: Adjust Location / Adjust Bulk requests waiting
// for approval (app/api/adjustment-requests, lib/adjustments.ts). Approvers
// see everyone's and can approve / reject; anyone else sees their own and can
// cancel a pending one. `onChanged` lets the tab bar refresh its badge.

// Shown until these keys are added to the "scan" section of lib/pageLabels.ts.
const FALLBACK_LABELS = {
  approvals_title: "Adjustment Requests",
  approvals_description:
    "Adjustments waiting for approval. Approving applies each line's difference (requested − system qty when requested) to the stock as it is now, so picks and ships since then are kept.",
  status_pending: "Pending",
  status_approved: "Approved",
  status_rejected: "Rejected",
  status_cancelled: "Cancelled",
  status_all: "All",
  th_request: "Request",
  th_type: "Type",
  th_note: "Reason / description",
  no_reason: "No reason given",
  th_requested_by: "Requested by",
  th_reviewed: "Reviewed",
  th_at_request: "At request",
  th_requested: "Requested",
  th_now: "Now",
  th_after_approval: "After approval",
  th_applied: "Applied",
  kind_location: "Adjust",
  kind_bulk: "Bulk",
  review_note: "Note (optional, shown to the requester)",
  approve: "Approve",
  reject: "Reject",
  cancel_request: "Cancel request",
  confirm_approve: "Approve this request? Stock changes immediately.",
  confirm_cancel: "Cancel this request?",
  stock_changed: "Stock changed since the request",
  would_go_negative: "Would go below 0 — reject and count again",
  no_requests: "No requests.",
  load_more: "Load more",
  ecer: "ecer",
};

const STATUS_TABS: { key: AdjustmentRequestStatus | "ALL"; label: keyof typeof FALLBACK_LABELS }[] = [
  { key: "PENDING", label: "status_pending" },
  { key: "APPROVED", label: "status_approved" },
  { key: "REJECTED", label: "status_rejected" },
  { key: "CANCELLED", label: "status_cancelled" },
  { key: "ALL", label: "status_all" },
];

const STATUS_STYLE: Record<AdjustmentRequestStatus, string> = {
  PENDING: "bg-amber-950/60 text-amber-400",
  APPROVED: "bg-emerald-950/60 text-emerald-400",
  REJECTED: "bg-red-950/60 text-red-400",
  CANCELLED: "bg-zinc-800 text-zinc-400",
};

const PAGE = 50;

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtQty(n: number | null) {
  return n === null ? "—" : n.toLocaleString();
}

function fmtDelta(n: number) {
  return `${n > 0 ? "+" : ""}${n.toLocaleString()}`;
}

type ListResponse = {
  rows: AdjustmentRequestRow[];
  hasMore: boolean;
  pendingCount: number;
  canApprove: boolean;
  userId: number;
};

export function AdjustmentApprovals({ onChanged }: { onChanged?: (pendingCount: number) => void }) {
  const router = useRouter();
  const labels = usePageLabels("scan", FALLBACK_LABELS);
  const [status, setStatus] = useState<AdjustmentRequestStatus | "ALL">("PENDING");
  const [limit, setLimit] = useState(PAGE);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<{ id: number; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ status, limit: String(limit) });
      const res = await fetch(`/api/adjustment-requests?${params}`);
      const body = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (res.ok) {
        setData(body);
        onChanged?.(body.pendingCount);
        // Pending queue: open the first one so its lines are visible at once.
        if (status === "PENDING" && body.rows.length > 0) {
          setExpandedId((prev) => (body.rows.some((r: AdjustmentRequestRow) => r.id === prev) ? prev : body.rows[0].id));
        }
      } else {
        setError(body.error ?? "Failed to load requests");
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // onChanged is a prop callback; reloading on its identity isn't wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, limit, reloadKey]);

  const act = useCallback(
    async (id: number, action: "approve" | "reject" | "cancel") => {
      if (action === "approve" && !window.confirm(labels.confirm_approve)) return;
      if (action === "cancel" && !window.confirm(labels.confirm_cancel)) return;
      setBusyId(id);
      setActionError(null);
      const res = await fetch(`/api/adjustment-requests/${id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: notes[id]?.trim() || undefined }),
      });
      const body = await res.json().catch(() => ({}));
      setBusyId(null);
      if (!res.ok) {
        setActionError({ id, message: body.error ?? "Failed" });
        return;
      }
      setNotes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setReloadKey((k) => k + 1);
      if (action === "approve") router.refresh();
    },
    [labels.confirm_approve, labels.confirm_cancel, notes, router]
  );

  const rows = data?.rows ?? [];

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500 max-w-3xl">{labels.approvals_description}</p>

      <div className="border border-zinc-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-4 flex-wrap">
          <h3 className="text-sm font-medium text-zinc-300">{labels.approvals_title}</h3>
          <div className="flex items-center gap-3">
            {loading && <span className="text-xs text-zinc-600">Loading...</span>}
            <div className="flex gap-1 border border-zinc-800 rounded-md p-0.5">
              {STATUS_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setStatus(t.key);
                    setLimit(PAGE);
                    setExpandedId(null);
                  }}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                    status === t.key ? "bg-amber-500 text-zinc-950" : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {labels[t.label]}
                  {t.key === "PENDING" && (data?.pendingCount ?? 0) > 0 && (
                    <span
                      className={`ml-1.5 px-1.5 rounded-full text-[10px] ${
                        status === t.key ? "bg-zinc-950 text-amber-400" : "bg-amber-500 text-zinc-950"
                      }`}
                    >
                      {data!.pendingCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error ? (
          <div className="px-4 py-6 text-center text-red-400 text-sm">{error}</div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-6 text-center text-zinc-600 text-sm">{loading ? "" : labels.no_requests}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="py-2 px-4 w-6"></th>
                  <th className="py-2 px-4">{labels.th_request}</th>
                  <th className="py-2 px-4">{labels.th_type}</th>
                  <th className="py-2 px-4">{labels.th_note}</th>
                  <th className="py-2 px-4 text-right">{labels.th_lines}</th>
                  <th className="py-2 px-4">{labels.th_requested_by}</th>
                  <th className="py-2 px-4 whitespace-nowrap">{labels.th_created}</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4">{labels.th_reviewed}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const open = expandedId === r.id;
                  const isPending = r.status === "PENDING";
                  const canApprove = !!data?.canApprove && isPending;
                  const canCancel = isPending && r.requestedBy === data?.userId;
                  const blocked = r.lines.some((l) => l.afterApproval !== null && l.afterApproval < 0);
                  return (
                    <Fragment key={r.id}>
                      <tr
                        onClick={() => setExpandedId(open ? null : r.id)}
                        className={`border-b border-zinc-900 cursor-pointer hover:bg-zinc-900/60 ${open ? "row-open" : ""}`}
                      >
                        <td className="py-2 px-4 text-zinc-600 text-xs">
                          <span className={`inline-block transition-transform ${open ? "rotate-90" : ""}`}>▶</span>
                        </td>
                        <td className="py-2 px-4 font-mono text-amber-500 whitespace-nowrap">
                          {r.requestCode}
                          {r.adjustmentCode && (
                            <span className="ml-1.5 text-zinc-500 text-xs">→ {r.adjustmentCode}</span>
                          )}
                        </td>
                        <td className="py-2 px-4 text-zinc-400">
                          {r.kind === "BULK" ? labels.kind_bulk : labels.kind_location}
                        </td>
                        <td className="py-2 px-4 text-zinc-300 max-w-xs truncate" title={r.note ?? undefined}>
                          {r.note || "—"}
                        </td>
                        <td className="py-2 px-4 text-right font-mono">{r.lineCount}</td>
                        <td className="py-2 px-4 text-zinc-500">{r.requestedByName ?? "—"}</td>
                        <td className="py-2 px-4 text-zinc-500 whitespace-nowrap">{fmtTime(r.requestedAt)}</td>
                        <td className="py-2 px-4">
                          <span className={`text-[11px] px-1.5 py-0.5 rounded ${STATUS_STYLE[r.status]}`}>
                            {labels[`status_${r.status.toLowerCase()}`]}
                          </span>
                        </td>
                        <td className="py-2 px-4 text-zinc-500 text-xs">
                          {r.reviewedByName ? (
                            <>
                              {r.reviewedByName}
                              <div className="text-zinc-600">{fmtTime(r.reviewedAt)}</div>
                              {r.reviewNote && <div className="text-zinc-400 mt-0.5">“{r.reviewNote}”</div>}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>

                      {open && (
                        <tr className="row-detail border-b border-zinc-900">
                          <td colSpan={9} className="px-4 py-3 bg-zinc-950/50 space-y-3">
                            <div className="border-l-2 border-amber-500 pl-3 py-1">
                              <div className="text-[11px] uppercase tracking-wide text-zinc-500">
                                {labels.th_note} · {r.requestedByName ?? "—"}
                              </div>
                              <div className={`text-sm whitespace-pre-wrap ${r.note ? "text-zinc-100" : "text-zinc-600 italic"}`}>
                                {r.note || labels.no_reason}
                              </div>
                            </div>
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-left text-zinc-600 border-b border-zinc-800">
                                  <th className="py-1.5 pr-4">{labels.location}</th>
                                  <th className="py-1.5 pr-4">SKU</th>
                                  <th className="py-1.5 pr-4">{labels.th_product}</th>
                                  <th className="py-1.5 pr-4 text-right">{labels.th_at_request}</th>
                                  <th className="py-1.5 pr-4 text-right">{labels.th_requested}</th>
                                  <th className="py-1.5 pr-4 text-right">{labels.th_delta}</th>
                                  {isPending ? (
                                    <>
                                      <th className="py-1.5 pr-4 text-right">{labels.th_now}</th>
                                      <th className="py-1.5 pr-4 text-right">{labels.th_after_approval}</th>
                                    </>
                                  ) : (
                                    <th className="py-1.5 pr-4 text-right">{labels.th_applied}</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody>
                                {r.lines.map((l, i) => {
                                  const changed = l.currentQuantity !== null && l.currentQuantity !== l.systemQuantity;
                                  const negative = l.afterApproval !== null && l.afterApproval < 0;
                                  return (
                                    <tr key={i} className="border-b border-zinc-900 last:border-0">
                                      <td className="py-1.5 pr-4 font-mono text-zinc-300 whitespace-nowrap">
                                        {l.locationCode}
                                        {l.unmarkedOnly && (
                                          <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-zinc-800 text-zinc-400 font-sans">
                                            {labels.ecer}
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-1.5 pr-4 font-mono text-zinc-300">{l.itemSku}</td>
                                      <td className="py-1.5 pr-4 text-zinc-500">{l.itemName ?? "—"}</td>
                                      <td className="py-1.5 pr-4 text-right font-mono text-zinc-400">
                                        {fmtQty(l.systemQuantity)}
                                      </td>
                                      <td className="py-1.5 pr-4 text-right font-mono text-zinc-300">
                                        {fmtQty(l.requestedQuantity)}
                                      </td>
                                      <td
                                        className={`py-1.5 pr-4 text-right font-mono ${l.delta > 0 ? "text-amber-400" : "text-red-400"}`}
                                      >
                                        {fmtDelta(l.delta)}
                                      </td>
                                      {isPending ? (
                                        <>
                                          <td
                                            title={changed ? labels.stock_changed : undefined}
                                            className={`py-1.5 pr-4 text-right font-mono ${changed ? "text-amber-300" : "text-zinc-400"}`}
                                          >
                                            {changed && "⚠ "}
                                            {fmtQty(l.currentQuantity)}
                                          </td>
                                          <td
                                            title={negative ? labels.would_go_negative : undefined}
                                            className={`py-1.5 pr-4 text-right font-mono ${negative ? "text-red-400" : "text-zinc-200"}`}
                                          >
                                            {fmtQty(l.afterApproval)}
                                          </td>
                                        </>
                                      ) : (
                                        <td className="py-1.5 pr-4 text-right font-mono text-zinc-400">
                                          {l.appliedPrevious === null
                                            ? "—"
                                            : `${fmtQty(l.appliedPrevious)} → ${fmtQty(l.appliedNew)}`}
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>

                            {(canApprove || canCancel) && (
                              <div className="flex items-end gap-2 flex-wrap">
                                {canApprove && (
                                  <label className="flex-1 min-w-64 flex flex-col gap-1">
                                    <span className="text-xs text-zinc-500">{labels.review_note}</span>
                                    <input
                                      type="text"
                                      value={notes[r.id] ?? ""}
                                      onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                                      className="w-full px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-sm focus:outline-none focus:border-amber-500"
                                    />
                                  </label>
                                )}
                                {canApprove && (
                                  <button
                                    type="button"
                                    onClick={() => act(r.id, "approve")}
                                    disabled={busyId === r.id || blocked}
                                    title={blocked ? labels.would_go_negative : undefined}
                                    className="px-4 py-1.5 rounded-md bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 disabled:opacity-40 transition-colors"
                                  >
                                    {labels.approve}
                                  </button>
                                )}
                                {canApprove && (
                                  <button
                                    type="button"
                                    onClick={() => act(r.id, "reject")}
                                    disabled={busyId === r.id}
                                    className="px-4 py-1.5 rounded-md border border-red-900 text-red-400 text-sm font-medium hover:bg-red-950/40 disabled:opacity-40 transition-colors"
                                  >
                                    {labels.reject}
                                  </button>
                                )}
                                {canCancel && (
                                  <button
                                    type="button"
                                    onClick={() => act(r.id, "cancel")}
                                    disabled={busyId === r.id}
                                    className="px-4 py-1.5 rounded-md border border-zinc-700 text-zinc-400 text-sm hover:text-zinc-200 disabled:opacity-40 transition-colors"
                                  >
                                    {labels.cancel_request}
                                  </button>
                                )}
                              </div>
                            )}

                            {actionError?.id === r.id && (
                              <p className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-md px-3 py-2">
                                {actionError.message}
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data?.hasMore && !error && (
          <div className="px-4 py-2 border-t border-zinc-800 text-center">
            <button
              type="button"
              onClick={() => setLimit((l) => l + PAGE)}
              disabled={loading}
              className="text-xs text-amber-500 hover:text-amber-400 disabled:opacity-50"
            >
              {labels.load_more}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
