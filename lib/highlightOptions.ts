// Settings → Appearance → Highlights: which parts of the "opened row" and
// table-header styling show. Safe to import anywhere (no DB access).
//
// The root layout puts the ones that are on in <html data-hl="bar arrow …">;
// globals.css only draws each part when its key is listed there.

export const HIGHLIGHT_OPTIONS = [
  {
    key: "fill",
    label: "Tint opened rows",
    hint: "Accent-colored background on a row you open and its details",
  },
  {
    key: "bar",
    label: "Left bar on opened rows",
    hint: "Accent bar down the left of a row you open and its details",
  },
  {
    key: "arrow",
    label: "Accent arrow on opened rows",
    hint: "The ▶ of an opened row turns the accent color",
  },
  {
    key: "box",
    label: "Box around opened rows",
    hint: "Outline an opened row and its sub-table on all four sides (Total Stock)",
  },
  {
    key: "headtext",
    label: "Accent header text on opened rows",
    hint: "The column headers of an opened row's details turn the accent color",
  },
  {
    key: "headfill",
    label: "Accent-tinted table headers",
    hint: "Table headers in an accent tint instead of plain grey",
  },
  {
    key: "headline",
    label: "Line under table headers",
    hint: "An accent line between a table's header and its rows",
  },
] as const;

export type HighlightOption = (typeof HIGHLIGHT_OPTIONS)[number]["key"];

export const DEFAULT_HIGHLIGHTS: HighlightOption[] = ["bar", "headtext"];

const KEYS = new Set<string>(HIGHLIGHT_OPTIONS.map((o) => o.key));

// Any array of option keys → the valid ones, in display order (empty is
// fine: no highlights). Not an array → null.
export function cleanHighlights(input: unknown): HighlightOption[] | null {
  if (!Array.isArray(input)) return null;
  const chosen = new Set(input.filter((k): k is string => typeof k === "string" && KEYS.has(k)));
  return HIGHLIGHT_OPTIONS.map((o) => o.key).filter((k) => chosen.has(k));
}

// For <html data-hl>.
export function highlightAttr(options: readonly string[] | null | undefined): string {
  return (cleanHighlights(options ?? DEFAULT_HIGHLIGHTS) ?? DEFAULT_HIGHLIGHTS).join(" ");
}
