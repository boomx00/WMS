// Accent color (Settings → General → Accent color). Safe to import anywhere
// (no DB access).
//
// The root layout puts it on <html> as --accent (plus --accent-contrast, the
// text color that reads on it). globals.css derives Tailwind's whole amber-*
// palette from --accent, so every amber class in the app — buttons, active
// tabs, location codes — and the selection highlights (.nav-current,
// .row-open, .row-detail) follow it.

export const DEFAULT_ACCENT = "#f59e0b"; // the original amber-500

// A few to try; any #rrggbb works.
export const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: "Amber", hex: "#f59e0b" },
  { name: "Orange", hex: "#f97316" },
  { name: "Rose", hex: "#f43f5e" },
  { name: "Pink", hex: "#ec4899" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Indigo", hex: "#6366f1" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Sky", hex: "#0ea5e9" },
  { name: "Cyan", hex: "#06b6d4" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "Emerald", hex: "#10b981" },
  { name: "Lime", hex: "#84cc16" },
];

// "#ABC", "abc", "#aabbcc" → "#aabbcc"; anything else → null.
export function normalizeHex(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let hex = input.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) hex = hex.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
}

// Near-black or white, whichever reads better on the accent (WCAG luminance).
export function accentContrast(hex: string): string {
  const n = normalizeHex(hex) ?? DEFAULT_ACCENT;
  const channel = (i: number) => {
    const c = parseInt(n.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  // Contrast against #09090b (zinc-950) vs white; pick the higher.
  const dark = (luminance + 0.05) / (0.0031 + 0.05);
  const light = 1.05 / (luminance + 0.05);
  return dark >= light ? "#09090b" : "#ffffff";
}

// The CSS variables for a hex, for <html style> or a live preview.
export function accentCssVars(hex: string | null | undefined): Record<string, string> {
  const accent = normalizeHex(hex) ?? DEFAULT_ACCENT;
  return { "--accent": accent, "--accent-contrast": accentContrast(accent) };
}

// ------------------------------------------------------------------
// Border color (Settings → Appearance → Border color). globals.css derives
// every grey border shade from --line (darker for faint lines, lighter for
// input boxes), so this one color sets the mood of every border.
// ------------------------------------------------------------------

export const DEFAULT_BORDER = "#3f3f46"; // zinc-700, the original grey

// Dark-background-friendly picks; any #rrggbb works.
export const BORDER_PRESETS: { name: string; hex: string }[] = [
  { name: "Zinc", hex: "#3f3f46" },
  { name: "Light zinc", hex: "#52525b" },
  { name: "Slate", hex: "#334155" },
  { name: "Gray", hex: "#374151" },
  { name: "Stone", hex: "#44403c" },
  { name: "Navy", hex: "#1e3a5f" },
  { name: "Teal", hex: "#134e4a" },
  { name: "Forest", hex: "#1f4d2e" },
  { name: "Brown", hex: "#4a3728" },
  { name: "Wine", hex: "#4c1d2f" },
  { name: "Plum", hex: "#3b2350" },
  { name: "Olive", hex: "#3f4a2a" },
];

export function borderCssVars(hex: string | null | undefined): Record<string, string> {
  return { "--line": normalizeHex(hex) ?? DEFAULT_BORDER };
}
