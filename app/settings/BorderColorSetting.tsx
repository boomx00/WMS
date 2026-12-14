"use client";

import { useEffect, useRef, useState } from "react";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { BORDER_PRESETS, DEFAULT_BORDER, borderCssVars, normalizeHex } from "@/lib/accentColor";

// Settings → Appearance → Border color (lib/accentColor.ts). Every grey border
// in the app — tables, cards, inputs, row lines — is derived from this one
// color (globals.css, "Borders"). Type a hex code or pick a preset: the whole
// app previews it right away; Save keeps it for everyone.

// Shown until these keys are added to the "settings_page" section of lib/pageLabels.ts.
export const BORDER_COLOR_LABELS = {
  border_color: "Border color",
  border_color_description:
    "The color of every border and line — tables, cards, inputs, row lines. Fainter lines and input boxes are derived from it. Type a hex code or pick one below — it previews immediately; Save keeps it for everyone.",
  border_color_invalid: "Enter a hex code like #334155",
  border_color_save: "Save",
  border_color_reset: "Reset to grey",
  border_color_saved: "Saved",
  border_color_failed: "Failed to save",
  border_color_preview: "Preview",
};

function applyPreview(hex: string) {
  for (const [k, v] of Object.entries(borderCssVars(hex))) document.documentElement.style.setProperty(k, v);
}

export default function BorderColorSetting({ initial, readOnly }: { initial: string; readOnly: boolean }) {
  const labels = usePageLabels("settings_page", BORDER_COLOR_LABELS);
  const [saved, setSaved] = useState(normalizeHex(initial) ?? DEFAULT_BORDER);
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
        body: JSON.stringify({ borderColor: hex }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? labels.border_color_failed);
      const stored = normalizeHex(data.borderColor) ?? hex;
      setSaved(stored);
      setText(stored);
      setMessage({ ok: true, text: labels.border_color_saved });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : labels.border_color_failed });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30 space-y-4">
      <div>
        <div className="text-sm font-medium">{labels.border_color}</div>
        <p className="text-xs text-zinc-400 mt-1 max-w-md">{labels.border_color_description}</p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="color"
          value={valid ?? saved}
          onChange={(e) => setText(e.target.value)}
          disabled={readOnly}
          aria-label={labels.border_color}
          className="h-9 w-12 rounded-md border border-zinc-700 bg-zinc-900 p-1 cursor-pointer disabled:cursor-not-allowed"
        />
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={readOnly}
          spellCheck={false}
          placeholder="#334155"
          className={`w-32 px-3 py-2 rounded-md bg-zinc-900 border text-sm font-mono focus:outline-none ${
            valid ? "border-zinc-500 focus:border-amber-500" : "border-red-800"
          }`}
        />
        <button
          type="button"
          onClick={() => valid && save(valid)}
          disabled={readOnly || saving || !dirty}
          className="px-4 py-2 rounded-md bg-amber-500 text-zinc-950 text-sm font-medium hover:bg-amber-400 disabled:opacity-40 transition-colors"
        >
          {labels.border_color_save}
        </button>
        <button
          type="button"
          onClick={() => {
            setText(DEFAULT_BORDER);
            if (saved !== DEFAULT_BORDER) save(DEFAULT_BORDER);
          }}
          disabled={readOnly || saving || (saved === DEFAULT_BORDER && text === DEFAULT_BORDER)}
          className="btn-secondary px-3 py-2 rounded-md text-sm"
        >
          {labels.border_color_reset}
        </button>
      </div>
      {!valid && <p className="text-xs text-red-400">{labels.border_color_invalid}</p>}
      {message && <p className={`text-xs ${message.ok ? "text-emerald-400" : "text-red-400"}`}>{message.text}</p>}

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {BORDER_PRESETS.map((p) => {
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
              <span className="h-5 w-5 rounded shrink-0 border-2" style={{ borderColor: p.hex, backgroundColor: "#09090b" }} />
              <span className="min-w-0">
                <span className="block text-xs text-zinc-200">{p.name}</span>
                <span className="block text-[11px] font-mono text-zinc-400">{p.hex}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Uses the same border classes as the real pages. */}
      <div>
        <div className="text-[11px] uppercase tracking-wide text-zinc-400 mb-1.5">{labels.border_color_preview}</div>
        <div className="border border-zinc-700 rounded-lg overflow-hidden text-sm">
          <div className="px-3 py-2 border-b border-zinc-700 text-zinc-100 font-medium">Table / card border</div>
          <div className="px-3 py-2 border-b border-zinc-800 text-zinc-300">Row line</div>
          <div className="px-3 py-2 border-b border-zinc-800/60 text-zinc-300">Faint row line</div>
          <div className="px-3 py-2">
            <input
              readOnly
              value="Input box"
              className="w-full px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-500 text-sm text-zinc-200 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
