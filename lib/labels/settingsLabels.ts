// Texts of the Settings page (the "settings_page" section of
// lib/pageLabels.ts) that started as component fallbacks or live in their
// own label files. Collected here so lib/pageLabels.ts can include them —
// which is what makes them show up (and be translatable) on
// Settings → Translations. The components import their own object from
// here, so a text lives in exactly one place.
// Plain module: no "use client", safe on the server.

import { SETTINGS_WAREHOUSE_LABELS } from "@/lib/warehouseLabels";
import { OPERATIONS_FREEZE_LABELS } from "@/lib/operationsFreezeLabels";
import { OPNAME_CYCLE_SETTINGS_LABELS } from "@/lib/stockOpnamePlanLabels";
import { OFFICE_HOUR_SETTINGS_LABELS } from "@/lib/dashboardLabels";

// From app/settings/SettingsForm.tsx
export const SETTINGS_FORM_LABELS = {
  appearance: "Appearance",
  group_operations: "Operations",
  group_display: "Display",
  view_only: "View only",
  view_only_hint: "Your role can view this tab but not change it",
  no_tabs: "Your role can't view any Settings tab. Ask a Manager to grant one on Permissions.",
  section_operations: "Operations",
  section_dates: "Dates & cycles",
  section_stock_rules: "Stock rules",
  tab_description_general:
    "Operations freeze, adjustment approval, office day, stock opname cycle, ledger start and stock rules.",
  tab_description_locations: "Each warehouse's default receiving and staging locations, and SO marking.",
  tab_description_pda: "Units, maximums and product-code matching on the PDA.",
  tab_description_appearance: "Accent color, border color and how opened rows are highlighted.",
};

// From app/settings/StockColumnsSettings.tsx
export const STOCK_COLUMNS_LABELS = {
  ...SETTINGS_WAREHOUSE_LABELS,
  stock_column_confirm_delete_used:
    'Delete the column "{name}"? {n} location(s) show under it — they\'ll be set to "Total only" (still counted in the total, under no column).',
};

// From app/settings/AccentColorSetting.tsx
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

// From app/settings/BorderColorSetting.tsx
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

// From app/settings/HighlightSettings.tsx
export const HIGHLIGHT_LABELS = {
  highlights: "Highlights",
  highlights_description:
    "How an opened row and table headers are marked, on every page. Changes save and apply immediately.",
  highlights_failed: "Failed to save",
  highlights_preview: "Preview",
  hl_fill: "Tint opened rows",
  hl_fill_hint: "Accent-colored background on a row you open and its details",
  hl_bar: "Left bar on opened rows",
  hl_bar_hint: "Accent bar down the left of a row you open and its details",
  hl_arrow: "Accent arrow on opened rows",
  hl_arrow_hint: "The ▶ of an opened row turns the accent color",
  hl_box: "Box around opened rows",
  hl_box_hint: "Outline an opened row and its sub-table on all four sides",
  hl_headtext: "Accent header text on opened rows",
  hl_headtext_hint: "The column headers of an opened row's details turn the accent color",
  hl_headfill: "Accent-tinted table headers",
  hl_headfill_hint: "Table headers in an accent tint instead of plain grey",
  hl_headline: "Line under table headers",
  hl_headline_hint: "An accent line between a table's header and its rows",
};

// From app/settings/AdjustmentApprovalSetting.tsx
export const ADJUSTMENT_APPROVAL_LABELS = {
  adjustment_approval: "Adjustment approval",
  adjustment_approval_description:
    "Adjust, Bulk Adjust, Adjust Packs and Adjust Pallet Qty from roles without “Approve adjustments” wait in System Control → Approvals until approved. Manager always approves; tick other roles on Permissions. Approvers' own adjustments apply straight away.",
  adjustment_approval_failed: "Failed to save",
};

// From app/settings/LocationStockCardsSettings.tsx
export const LOCATION_STOCK_CARDS_LABELS = {
  location_stock_cards: "Location Stock Cards",
  location_stock_cards_description:
    "The cards at the top of the Location Stock page. Each card adds up the stock in the location types ticked for it. Units are optional: tick some to show the total in those units (a product counts in each one it has — e.g. Pack counts cartons × packs per carton plus loose packs); tick none to show each product in its own primary unit.",
  card_name: "Card name",
  card_location_types: "Location types",
  card_units: "Show in units",
  card_units_automatic: "Automatic (each product's primary unit)",
  card_add: "Add card",
  card_new: "New card",
  card_edit: "Edit",
  card_delete: "Delete",
  card_move_up: "Move up",
  card_move_down: "Move down",
  card_none: "No cards yet — the Location Stock page shows none.",
  card_confirm_delete: 'Delete the card "{name}"?',
  card_pick_type: "Tick at least one location type.",
  card_unknown_type: "(deleted type)",
  default_lang: "English",
  Indonesian: "Indonesian",
  Chinese: "Chinese",
  save: "Save",
  cancel: "Cancel",
};

// From app/settings/PdaRulesSettings.tsx
export const PDA_RULES_LABELS = {
  pda_rules: "PDA",
  pda_lookup: "Product code accepts",
  pda_lookup_description:
    "What a code scanned or typed into the PDA's product field is matched against. A pallet label is matched by its SKU segment, so it needs SKU or Legacy SKU.",
  pda_lookup_sku: "SKU",
  pda_lookup_legacy: "Legacy SKU",
  pda_lookup_barcode: "Carton barcode (incl. extra barcodes)",
  pda_units: "Quantity units",
  pda_units_description:
    "Which units the PDA offers for typing a quantity. Names come from each product's category (Items → Categories). A product without a storage unit always gets its primary unit.",
  pda_units_picking: "Picking",
  pda_units_shipping: "Shipping",
  pda_unit_storage: "Storage unit (e.g. Pallet)",
  pda_unit_primary: "Primary unit (e.g. Carton)",
  pda_strict: "Strict mode",
  pda_strict_description:
    "While on, one pick or one ship can move at most the amounts below, so a whole order can't be scanned in one go. Off = no maximum.",
  pda_max_pick: "Max per pick",
  pda_max_ship: "Max per ship",
  pda_max_none: "No maximum",
  pda_basis_storage: "storage units (e.g. pallets)",
  pda_basis_primary: "primary units (e.g. cartons)",
  pda_basis_note:
    "A maximum in storage units is converted per product (1 pallet = that product's cartons per pallet); it doesn't apply to products without a storage unit.",
  pda_save: "Save",
  pda_saved: "Saved",
  pda_save_failed: "Couldn't save",
  pda_need_one: "Tick at least one",
};

// From app/settings/LocationStockUnitsSetting.tsx
export const LOCATION_STOCK_UNITS_SETTINGS_LABELS = {
  location_stock_units: "Location Stock totals",
  location_stock_units_description:
    "Which units of measure the Location Stock cards (Total, Floor, Rack) add up in. Each product counts in every ticked unit it has — e.g. Pack counts cartons × packs per carton plus loose packs; Pallet uses each product's cartons per pallet. Units come from Items → Units.",
  location_stock_units_automatic: "Automatic — each product's primary unit",
  location_stock_units_automatic_hint: "Nothing ticked: Carton products total in Carton, Kilogram products in Kilogram, and so on.",
  location_stock_units_saved: "Saved.",
  location_stock_units_save_failed: "Failed to save",
  location_stock_units_none: "No units yet — add them on Items → Units.",
  save: "Save",
};

export const SETTINGS_EXTRA_LABELS = {
  ...SETTINGS_WAREHOUSE_LABELS,
  ...OPERATIONS_FREEZE_LABELS,
  ...OPNAME_CYCLE_SETTINGS_LABELS,
  ...OFFICE_HOUR_SETTINGS_LABELS,
  ...SETTINGS_FORM_LABELS,
  ...STOCK_COLUMNS_LABELS,
  ...ACCENT_COLOR_LABELS,
  ...BORDER_COLOR_LABELS,
  ...HIGHLIGHT_LABELS,
  ...ADJUSTMENT_APPROVAL_LABELS,
  ...LOCATION_STOCK_CARDS_LABELS,
  ...PDA_RULES_LABELS,
  ...LOCATION_STOCK_UNITS_SETTINGS_LABELS,
};
