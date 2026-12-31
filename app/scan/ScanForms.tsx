"use client";

import { useEffect, useState } from "react";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { useCan } from "@/lib/AccessContext";
import { InboundForm } from "./_forms/InboundForm";
import { InitialStockForm } from "./_forms/InitialStockForm";
import { ConfirmInboundForm } from "./_forms/ConfirmInboundForm";
import { ShipForm } from "./_forms/ShipForm";
import { AdjustForm } from "./_forms/AdjustForm";
import { CheckSoForm } from "./_forms/CheckSoForm";
import { CorrectQtyForm } from "./_forms/CorrectQtyForm";
import { AdjustBulkForm } from "./_forms/AdjustBulkForm";
import { AdjustPacksForm } from "./_forms/AdjustPacksForm";
import { AdjustmentApprovals } from "./_forms/AdjustmentApprovals";
import { SCAN_TABS_LABELS as FALLBACK_LABELS } from "@/lib/labels/scanLabels";

type Tab =
  | "INBOUND"
  | "SHIP"
  | "INITIAL_STOCK"
  | "CONFIRM"
  | "ADJUST_LOCATION"
  | "ADJUST_BULK"
  | "ADJUST_PACKS"
  | "ADJUST_PALLET_QTY"
  | "CHECK_SO"
  | "APPROVALS";
export default function ScanForms() {
  const labels = usePageLabels("scan", FALLBACK_LABELS)
  const can = useCan();
  const canApprove = can("scan.approveAdjustments");
  const canRequest = 
    can("scan.adjustLocation") || can("scan.adjustBulk") || can("scan.adjustPacks") || can("scan.correctQty");
  // Each tab is its own permission on /permissions (see lib/pages.ts).
  // Approvals: approvers see every request; anyone else with an Adjust tab
  // sees only their own, so for them it's called "My Requests".
  const allTabs: { key: Tab; label: string; show: boolean }[] = [
    { key: "INBOUND", label: labels.th_inbound, show: can("scan.inbound") },
    { key: "ADJUST_LOCATION", label: labels.th_adjust, show: can("scan.adjustLocation") },
    { key: "ADJUST_BULK", label: labels.th_adjust_bulk, show: can("scan.adjustBulk") },
    { key: "ADJUST_PACKS", label: labels.th_adjust_packs, show: can("scan.adjustPacks") },
    { key: "ADJUST_PALLET_QTY", label: labels.th_correct, show: can("scan.correctQty") },
    { key: "APPROVALS", label: canApprove ? labels.th_approvals : labels.th_my_requests, show: canApprove || canRequest },
    // { key: "CHECK_SO", label: labels.th_check_so },
  ];
  const tabs = allTabs.filter((t) => t.show);
  const [selected, setTab] = useState<Tab | null>(null);
  // Falls back to the first tab this role may use.
  const tab: Tab | null = tabs.some((t) => t.key === selected) ? selected : tabs[0]?.key ?? null;

  // Badge on the Approvals tab: requests waiting (approvers: everyone's;
  // others: their own). Re-read whenever the tab changes, so a submit on
  // Adjust / Bulk Adjust shows up when switching over.
  const [pendingCount, setPendingCount] = useState(0);
  const showApprovals = canApprove || canRequest;
  useEffect(() => {
    if (!showApprovals || tab === "APPROVALS") return;
    let cancelled = false;
    fetch("/api/adjustment-requests?status=PENDING&limit=1")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setPendingCount(data.pendingCount ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showApprovals, tab]);

  if (!tab) {
    return (
      <div className="border border-zinc-800 rounded-lg p-8 text-center text-sm text-zinc-500">
        Your role doesn&apos;t have access to any System Control tabs.
      </div>
    );
  }

  return (
    <div>
        <header className="mb-8">
        <h1 className="text-2xl font-semibold">{labels.page_header}</h1>
        <p className="text-zinc-500 text-sm mt-1">
          {labels.header_description}
        </p>
      </header>
      <div className="flex gap-1 mb-6 border border-zinc-800 rounded-lg p-1 w-fit">
{tabs.map((t) => (
  <button
    key={t.key}
    onClick={() => setTab(t.key)}
    className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
      tab === t.key
        ? "bg-amber-500 text-zinc-950"
        : "text-zinc-400 hover:text-zinc-100"
    }`}
  >
    {t.label}
    {t.key === "APPROVALS" && pendingCount > 0 && (
      <span
        className={`ml-1.5 px-1.5 rounded-full text-[10px] ${
          tab === t.key ? "bg-zinc-950 text-amber-400" : "bg-amber-500 text-zinc-950"
        }`}
      >
        {pendingCount}
      </span>
    )}
  </button>
))}
      </div>
      {/* Forms stay form-width; the history lists below them use the full page. */}
      <div className="[&_form]:max-w-2xl">
{tab === "ADJUST_LOCATION" && <AdjustForm />}
{tab === "INBOUND" && <InboundForm />}
{tab === "SHIP" && <ShipForm />}
{tab === "INITIAL_STOCK" && <InitialStockForm />}
{tab === "CONFIRM" && <ConfirmInboundForm />}
{tab === "CHECK_SO" && <CheckSoForm />}
{tab === "ADJUST_PALLET_QTY" && <CorrectQtyForm />}
{tab === "ADJUST_BULK" && <AdjustBulkForm />}
{tab === "ADJUST_PACKS" && <AdjustPacksForm />}
{tab === "APPROVALS" && <AdjustmentApprovals onChanged={setPendingCount} />}
      </div>
    </div>
  );
}
