"use client";

import { useState } from "react";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { HIGHLIGHT_OPTIONS, type HighlightOption } from "@/lib/highlightOptions";

// Settings → Appearance → Highlights (lib/highlightOptions.ts). Each switch
// saves straight away and applies to the whole app at once (it's
// <html data-hl>, read by globals.css). The preview below uses the same
// classes as the real tables.

// Shown until these keys are added to the "settings_page" section of lib/pageLabels.ts.
export const HIGHLIGHT_LABELS = {
  highlights: "Highlights",
  highlights_description:
    "How an opened row and table headers are marked, on every page. Changes save and apply immediately.",
  highlights_failed: "Failed to save",
  highlights_preview: "Preview",
};

function applyHighlights(keys: Iterable<string>) {
  const on = new Set(keys);
  document.documentElement.setAttribute(
    "data-hl",
    HIGHLIGHT_OPTIONS.map((o) => o.key)
      .filter((k) => on.has(k))
      .join(" ")
  );
}

export default function HighlightSettings({
  initial,
  readOnly,
}: {
  initial: HighlightOption[];
  readOnly: boolean;
}) {
  const labels = usePageLabels("settings_page", HIGHLIGHT_LABELS);
  const [enabled, setEnabled] = useState<Set<HighlightOption>>(() => new Set(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(key: HighlightOption) {
    const before = enabled;
    const next = new Set(enabled);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    const list = HIGHLIGHT_OPTIONS.map((o) => o.key).filter((k) => next.has(k));

    // Apply now; roll back if the save fails.
    setEnabled(next);
    applyHighlights(list);
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ highlightOptions: list }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? labels.highlights_failed);
    } catch (err) {
      setEnabled(before);
      applyHighlights(before);
      setError(err instanceof Error ? err.message : labels.highlights_failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30 space-y-4">
      <div>
        <div className="text-sm font-medium">{labels.highlights}</div>
        <p className="text-xs text-zinc-400 mt-1 max-w-md">{labels.highlights_description}</p>
      </div>

      <div className="space-y-2">
        {HIGHLIGHT_OPTIONS.map((o) => {
          const on = enabled.has(o.key);
          return (
            <div key={o.key} className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm text-zinc-100">{o.label}</div>
                <div className="text-xs text-zinc-400">{o.hint}</div>
              </div>
              <button
                role="switch"
                aria-checked={on}
                aria-label={o.label}
                onClick={() => toggle(o.key)}
                disabled={saving || readOnly}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ${
                  on ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    on ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}

      {/* Same classes as Total Stock's table: an opened row with its sub-table. */}
      <div>
        <div className="text-[11px] uppercase tracking-wide text-zinc-400 mb-1.5">{labels.highlights_preview}</div>
        <div className="border border-zinc-700 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-head text-left">
                <th className="px-3 py-2 w-8"></th>
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">Qty</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-zinc-700 row-open block-open">
                <td className="px-3 py-2">
                  <span className="text-zinc-300 text-xs inline-block rotate-90">▶</span>
                </td>
                <td className="px-3 py-2 font-mono text-zinc-100">10023</td>
                <td className="px-3 py-2">Product A</td>
                <td className="px-3 py-2 text-right font-mono">1,240</td>
              </tr>
              <tr>
                <td colSpan={4} className="row-open-tail p-0">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="table-head table-head-connected text-left">
                        <th className="py-1.5 pl-11 pr-3">Location</th>
                        <th className="py-1.5 pl-3 pr-3 text-right">Qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-t border-zinc-700">
                        <td className="py-1.5 pl-11 pr-3 font-mono text-zinc-100">A.1.1</td>
                        <td className="py-1.5 pl-3 pr-3 text-right font-mono">840</td>
                      </tr>
                      <tr className="border-t border-zinc-700">
                        <td className="py-1.5 pl-11 pr-3 font-mono text-zinc-100">FLOOR</td>
                        <td className="py-1.5 pl-3 pr-3 text-right font-mono">400</td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
              <tr className="border-t border-zinc-700">
                <td className="px-3 py-2">
                  <span className="text-zinc-300 text-xs inline-block">▶</span>
                </td>
                <td className="px-3 py-2 font-mono text-zinc-100">10024</td>
                <td className="px-3 py-2">Product B</td>
                <td className="px-3 py-2 text-right font-mono">530</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
