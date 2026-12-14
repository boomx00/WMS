"use client";

import { useEffect, useRef, useState } from "react";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { ACCENT_PRESETS, DEFAULT_ACCENT, accentCssVars, normalizeHex } from "@/lib/accentColor";

// Settings → General → Accent color (lib/accentColor.ts). Type any hex code or
// click a preset: the whole app previews it right away; Save keeps it for
// everyone. Leaving without saving goes back to the saved color on reload.

// Shown until these keys are added to the "settings_page" section of lib/pageLabels.ts.
export const ACCENT_COLOR_LABELS = {
  accent_color: "Accent color",
  accent_color_description:
    "The color of buttons, active tabs, the page you're on in the menu, and rows you've opened. Type a hex code or pick one below — it previews immediately; Save keeps it for everyone.",
  accent_color_invalid: "Enter a hex code like #3b82f6",
  accent_color_save: "Save",
  accent_color_reset: "Reset to amber",
  accent_color_saved: "Saved",
  accent_color_failed: "Failed to save",
  accent_color_preview: "Preview",
  accent_color_preview_selected: "Selected",
  accent_color_preview_open: "Open row",
  accent_color_preview_details: "Its details",
};

function applyPreview(hex: string) {
  const vars = accentCssVars(hex);
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
}

export default function AccentColorSetting({ initial, readOnly }: { initial: string; readOnly: boolean }) {
  const labels = usePageLabels("settings_page", ACCENT_COLOR_LABELS);
  const [saved, setSaved] = useState(normalizeHex(initial) ?? DEFAULT_ACCENT);
  const [text, setText] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const valid = normalizeHex(text);
  const dirty = valid !== null && valid !== saved;

  // Preview every valid code as it's typed.
  useEffect(() => {
    if (valid) applyPreview(valid);
  }, [valid]);

  // Leaving Settings without saving: put the saved color back.
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  useEffect(() => () => applyPreview(savedRef.current), []);

  async function save(hex: string) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accentColor: hex }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? labels.accent_color_failed);
      const stored = normalizeHex(data.accentColor) ?? hex;
      setSaved(stored);
      setText(stored);
      setMessage({ ok: true, text: labels.accent_color_saved });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : labels.accent_color_failed });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30 space-y-4">
      <div>
        <div className="text-sm font-medium">{labels.accent_color}</div>
        <p className="text-xs text-zinc-500 mt-1 max-w-md">{labels.accent_color_description}</p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="color"
          value={valid ?? saved}
          onChange={(e) => setText(e.target.value)}
          disabled={readOnly}
          aria-label={labels.accent_color}
          className="h-9 w-12 rounded-md border border-zinc-700 bg-zinc-900 p-1 cursor-pointer disabled:cursor-not-allowed"
        />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={readOnly}
          spellCheck={false}
          placeholder="#3b82f6"
          className={`w-32 px-3 py-2 rounded-md bg-zinc-900 border text-sm font-mono focus:outline-none ${
            valid ? "border-zinc-800 focus:border-amber-500" : "border-red-800"
          }`}
        />
        <button
          type="button"
          onClick={() => valid && save(valid)}
          disabled={readOnly || saving || !dirty}
          className="px-4 py-2 rounded-md bg-amber-500 text-zinc-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-40 transition-colors"
        >
          {labels.accent_color_save}
        </button>
        <button
          type="button"
          onClick={() => {
            setText(DEFAULT_ACCENT);
            if (saved !== DEFAULT_ACCENT) save(DEFAULT_ACCENT);
          }}
          disabled={readOnly || saving || (saved === DEFAULT_ACCENT && text === DEFAULT_ACCENT)}
          className="px-3 py-2 rounded-md border border-zinc-700 text-zinc-400 text-sm hover:text-zinc-100 disabled:opacity-40 transition-colors"
        >
          {labels.accent_color_reset}
        </button>
      </div>
      {!valid && <p className="text-xs text-red-400">{labels.accent_color_invalid}</p>}
      {message && <p className={`text-xs ${message.ok ? "text-emerald-400" : "text-red-400"}`}>{message.text}</p>}

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {ACCENT_PRESETS.map((p) => {
          const chosen = valid === p.hex;
          return (
            <button
              key={p.hex}
              type="button"
              onClick={() => setText(p.hex)}
              disabled={readOnly}
              className={`flex items-center gap-2 px-2 py-1.5 rounded-md border text-left transition-colors disabled:cursor-not-allowed ${
                chosen ? "border-zinc-300 bg-zinc-800" : "border-zinc-800 hover:border-zinc-600"
              }`}
            >
              <span className="h-5 w-5 rounded shrink-0" style={{ backgroundColor: p.hex }} />
              <span className="min-w-0">
                <span className="block text-xs text-zinc-300">{p.name}</span>
                <span className="block text-[11px] font-mono text-zinc-500">{p.hex}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* What the highlights look like with this color. */}
      <div>
        <div className="text-[11px] uppercase tracking-wide text-zinc-500 mb-1.5">{labels.accent_color_preview}</div>
        <div className="flex items-start gap-4 flex-wrap">
          <div className="w-40 space-y-1">
            <div className="px-3 py-2 rounded-md text-sm text-zinc-400">Dashboard</div>
            <div className="nav-current px-3 py-2 rounded-md text-sm">{labels.accent_color_preview_selected}</div>
          </div>
          <div className="flex-1 min-w-56 border border-zinc-800 rounded-md overflow-hidden text-sm">
            <div className="px-3 py-2 text-zinc-400 border-b border-zinc-800">▶ A.1.1</div>
            <div className="row-open px-3 py-2">
              <span className="inline-block rotate-90">▶</span> {labels.accent_color_preview_open}
            </div>
            <div className="row-detail px-3 py-2 text-xs text-zinc-400">{labels.accent_color_preview_details}</div>
          </div>
          <span className="px-3 py-1.5 rounded-md bg-amber-500 text-zinc-950 text-sm font-medium">Button</span>
        </div>
      </div>
    </div>
  );
}
