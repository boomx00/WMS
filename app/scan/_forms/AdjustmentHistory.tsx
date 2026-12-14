"use client";

import { useEffect, useState } from "react";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import type { StockAdjustmentRow } from "@/app/api/stock-adjustments/route";

// The history list under System Control's Adjust Location / Adjust Packs /
// Adjust Pallet Qty tabs (app/api/stock-adjustments). Bump refreshKey after
// a successful submit to reload it.

export type AdjustmentKind = "LOCATION" | "PACKS" | "PALLET_QTY";

// Shown until these keys are added to the "scan" section of lib/pageLabels.ts.
const FALLBACK_LABELS = {
  adjustment_history: "Adjustment History",
  th_pallet: "Pallet",
  th_work_order: "MO",
  th_reason: "Reason",
  search_adjustments: "Search location, SKU, product, pallet, MO, reason…",
  no_adjustments: "No adjustments yet.",
  load_more: "Load more",
  unmarked_only_hint: "Staging location — previous / new are the unmarked (ecer) quantity",
  th_approved_by: "Approved by",
};

const PAGE = 100;

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtQty(n: number | null, unit: string) {
  return n === null ? "—" : `${n.toLocaleString()}${unit}`;
}

export function AdjustmentHistory({ kind, refreshKey = 0 }: { kind: AdjustmentKind; refreshKey?: number }) {
  const labels = usePageLabels("scan", FALLBACK_LABELS);
  const [rows, setRows] = useState<StockAdjustmentRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const q = search.trim();
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ kind, limit: String(limit) });
      if (q) params.set("q", q);
      const res = await fetch(`/api/stock-adjustments?${params}`);
      if (cancelled) return;
      if (res.ok) {
        const data: { rows: StockAdjustmentRow[]; hasMore: boolean } = await res.json();
        if (cancelled) return;
        setRows(data.rows);
        setHasMore(data.hasMore);
      } else {
        const data = await res.json().catch(() => ({}));
        if (!cancelled) setError(data.error ?? "Failed to load history");
      }
      if (!cancelled) setLoading(false);
    }, q ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [kind, q, limit, refreshKey]);

  const isPallet = kind === "PALLET_QTY";
  const unit = kind === "PACKS" ? " pk" : "";

  return (
    <div className="border border-zinc-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-4">
        <h3 className="text-sm font-medium text-zinc-300">{labels.adjustment_history}</h3>
        <div className="flex items-center gap-3">
          {loading && <span className="text-xs text-zinc-600">Loading...</span>}
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(PAGE);
            }}
            placeholder={labels.search_adjustments}
            className="w-72 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {error ? (
        <div className="px-4 py-6 text-center text-red-400 text-sm">{error}</div>
      ) : rows.length === 0 ? (
        <div className="px-4 py-6 text-center text-zinc-600 text-sm">{loading ? "" : labels.no_adjustments}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 text-xs border-b border-zinc-800">
                <th className="py-2 px-4 whitespace-nowrap">{labels.th_created}</th>
                {isPallet && <th className="py-2 px-4">{labels.th_pallet}</th>}
                {isPallet && <th className="py-2 px-4">{labels.th_work_order}</th>}
                <th className="py-2 px-4">{labels.location}</th>
                <th className="py-2 px-4">SKU</th>
                <th className="py-2 px-4">{labels.th_product}</th>
                <th className="py-2 px-4 text-right">{labels.th_previous}</th>
                <th className="py-2 px-4 text-right">{labels.th_new}</th>
                <th className="py-2 px-4 text-right">{labels.th_delta}</th>
                <th className="py-2 px-4">{labels.th_reason}</th>
                <th className="py-2 px-4">{labels.th_by}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-zinc-900 last:border-0 hover:bg-zinc-900/60">
                  <td className="py-2 px-4 text-zinc-500 whitespace-nowrap">{fmtTime(r.createdAt)}</td>
{isPallet && <td className="py-2 px-4 font-mono text-xs text-zinc-300 whitespace-nowrap">{r.palletLabel ?? "—"}</td>}
{isPallet && <td className="py-2 px-4 font-mono text-zinc-300 whitespace-nowrap">{r.workOrderNumber ?? "—"}</td>}
<td className="py-2 px-4 font-mono text-zinc-300 whitespace-nowrap">
  {r.locationCode}
                    {r.unmarkedOnly && (
                      <span
                        title={labels.unmarked_only_hint}
                        className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-zinc-800 text-zinc-400 font-sans"
                      >
                        ecer
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-4 font-mono text-zinc-300">{r.itemSku}</td>
                  <td className="py-2 px-4 text-zinc-500">{r.itemName ?? "—"}</td>
                  <td className="py-2 px-4 text-right font-mono text-zinc-400">{fmtQty(r.previousQuantity, unit)}</td>
                  <td className="py-2 px-4 text-right font-mono text-zinc-300">{fmtQty(r.newQuantity, unit)}</td>
                  <td className={`py-2 px-4 text-right font-mono ${r.delta > 0 ? "text-amber-400" : "text-red-400"}`}>
                    {r.delta > 0 ? "+" : ""}
                    {r.delta.toLocaleString()}
                    {unit}
                  </td>
                  <td className="py-2 px-4 text-zinc-400">{r.reason || "—"}</td>
                  <td className="py-2 px-4 text-zinc-500 whitespace-nowrap">
                    {r.username ?? "—"}
                    {r.approvedBy && (
                      <span
                        title={`${labels.th_approved_by}: ${r.approvedBy}${r.requestCode ? ` (${r.requestCode})` : ""}`}
                        className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-emerald-950/60 text-emerald-400"
                      >
                        ✓ {r.approvedBy}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {hasMore && !error && (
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
  );
}
