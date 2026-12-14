"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { FeedbackBox } from "./FeedbackBox";
import { AdjustmentHistory } from "./AdjustmentHistory";

// Shown until these keys are added to the "scan" section of lib/pageLabels.ts.
const FALLBACK_LABELS = {
  sent_for_approval: "Sent for approval as",
  stock_changes_after_approval: "Stock changes once it's approved (System Control → Approvals).",
  reason_required: "Reason",
  reason_missing: "Fill in the reason first",
};

export function AdjustForm() {
  const router = useRouter();
  const [locationCode, setLocationCode] = useState("");
  const [itemSku, setItemSku] = useState("");
  const [newQuantity, setNewQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const labels = usePageLabels("scan", FALLBACK_LABELS)
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!reason.trim()) {
      setError(labels.reason_missing);
      return;
    }
    setLoading(true);

    const res = await fetch("/api/location-stock/adjust", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locationCode: locationCode.trim(),
        itemSku: itemSku.trim(),
        newQuantity: Number(newQuantity),
        reason: reason.trim(),
      }),
    });
    setLoading(false);

    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to adjust quantity");
      return;
    }

    const data = await res.json();
    const sign = data.delta > 0 ? "+" : "";
    const change = `${data.itemSku} at ${data.locationCode}: ${data.previousQuantity} → ${data.newQuantity} (${sign}${data.delta})`;
    setSuccess(
      data.pending
        ? `${labels.sent_for_approval} ${data.requestCode} — ${change}. ${labels.stock_changes_after_approval}`
        : `Adjusted ${change}`
    );
    setLocationCode("");
    setItemSku("");
    setNewQuantity("");
    setReason("");
    setHistoryKey((k) => k + 1);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30 space-y-4">
        <p className="text-xs text-zinc-500">
          {labels.adjust_location_description}
        </p>

        <div>
          <label className="block text-xs text-zinc-500 mb-1">{labels.location}</label>
          <input
            type="text"
            value={locationCode}
            onChange={(e) => setLocationCode(e.target.value)}
            placeholder="A.1.1...."
            className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-sm font-mono focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-500 mb-1">SKU</label>
          <input
            type="text"
            value={itemSku}
            onChange={(e) => setItemSku(e.target.value)}
            className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-sm font-mono focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-500 mb-1">{labels.corrected_quantity}</label>
          <input
            type="number"
            min={0}
            value={newQuantity}
            onChange={(e) => setNewQuantity(e.target.value)}
            className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-sm font-mono focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-500 mb-1">
            {labels.reason_required} <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Physical recount, data entry error"
            className="w-full px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !locationCode || !itemSku || newQuantity === "" || !reason.trim()}
          className="px-4 py-2 rounded-md bg-amber-500 text-zinc-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-50 transition-colors"
        >
          {loading ? "Adjusting..." : labels.apply_adjustment}
        </button>

        <FeedbackBox error={error} success={success} />
      </form>

      <AdjustmentHistory kind="LOCATION" refreshKey={historyKey} />
    </div>
  );
}
