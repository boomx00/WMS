"use client";

import { useState } from "react";
import { usePageLabels } from "@/lib/hooks/usePageLabels";

// Settings → General → Adjustment approval (lib/adjustments.ts). While on,
// Adjust Location / Adjust Bulk from a role without "Approve adjustments"
// waits in System Control → Approvals. Who can approve is set on /permissions.

// Shown until these keys are added to the "settings_page" section of lib/pageLabels.ts.
export const ADJUSTMENT_APPROVAL_LABELS = {
  adjustment_approval: "Adjustment approval",
  adjustment_approval_description:
    "Adjust Location and Adjust Bulk from roles without “Approve adjustments” wait in System Control → Approvals until approved. Manager always approves; tick other roles on Permissions. Approvers' own adjustments apply straight away.",
  adjustment_approval_failed: "Failed to save",
};

export default function AdjustmentApprovalSetting({ initial, readOnly }: { initial: boolean; readOnly: boolean }) {
  const labels = usePageLabels("settings_page", ADJUSTMENT_APPROVAL_LABELS);
  const [enabled, setEnabled] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !enabled;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adjustmentApprovalRequired: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? labels.adjustment_approval_failed);
      setEnabled(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : labels.adjustment_approval_failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium">{labels.adjustment_approval}</div>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm">{labels.adjustment_approval_description}</p>
        </div>
        <button
          role="switch"
          aria-checked={enabled}
          aria-label={labels.adjustment_approval}
          onClick={toggle}
          disabled={saving || readOnly}
          className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
            enabled ? "bg-amber-500" : "bg-zinc-700"
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
              enabled ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
      {error && <p className="text-xs text-red-400 mt-3">{error}</p>}
    </div>
  );
}
