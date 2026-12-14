import { pgTable, serial, text, integer, timestamp, boolean, unique } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// App-wide settings, the PDA app version, and per-page label overrides.

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  allowDefaultCodeTransactions: boolean("allow_default_code_transactions").notNull().default(true),
  automaticInbound: boolean("automatic_inbound").notNull().default(false),
  automaticInboundFromRack: boolean("automatic_inbound_from_rack").notNull().default(false),
  allowUntrackedOutbound: boolean("allow_untracked_outbound").notNull().default(false),
  allowDefaultPicking: boolean("allow_default_picking").notNull().default(true),
  allowNegativeFloorStock: boolean("allow_negative_floor_stock").notNull().default(false),
  allowNegativeRackStock: boolean("allow_negative_rack_stock").notNull().default(false),
  // Total Stock ledgers are shown from this moment forward. Null = fall back
  // to DEFAULT_LEDGER_START_AT in lib/ledger.ts. Stored as UTC wall time.
  ledgerStartAt: timestamp("ledger_start_at"),
  // Order marking: picked stock in a staging location is reserved for the
  // SO / Tambahan it was picked for. Off = staging stock is one shared pool
  // any order can ship from (picking still counts per SO).
  markingEnabled: boolean("marking_enabled").notNull().default(true),
  // Office hour: when the Dashboard's office day starts, in minutes after
  // midnight WIB (420 = 07:00). Each day runs from this time to the same
  // time the next day — production works 07:00 → 07:00.
  officeDayStartMinutes: integer("office_day_start_minutes").notNull().default(420),
  // Stock opname cycle: a SKU opnamed in the current cycle isn't planned again
  // until the next one. WEEKLY or MONTHLY; start day 1 (Monday) to 7 (Sunday)
  // when weekly, or 1 to 31 when monthly (lib/stockOpnameCycle.ts).
  opnameCycleType: text("opname_cycle_type").notNull().default("WEEKLY"),
  opnameCycleStartDay: integer("opname_cycle_start_day").notNull().default(1),
  // Operations Freeze: while true, every API route that changes stock is
  // refused, for all roles, web and PDA (lib/operationsFreeze.ts).
  operationsFrozen: boolean("operations_frozen").notNull().default(false),
  // Adjustment approval: while true, Adjust Location / Adjust Bulk from a
  // role without "Approve adjustments" wait in System Control → Approvals
  // instead of changing stock (lib/adjustments.ts). Approvers' own
  // adjustments always apply straight away.
  adjustmentApprovalRequired: boolean("adjustment_approval_required").notNull().default(true),
  // Accent color as #rrggbb (Settings → General, lib/accentColor.ts): every
  // amber-* class and the selected / open highlights follow it.
  accentColor: text("accent_color").notNull().default("#f59e0b"),
  // Border color as #rrggbb (Settings → Appearance, lib/accentColor.ts):
  // every grey border shade is derived from it.
  borderColor: text("border_color").notNull().default("#3f3f46"),
  // Which highlight parts show (Settings → Appearance, lib/highlightOptions.ts):
  // any of fill, bar, arrow, box, headtext, headfill, headline.
  highlightOptions: text("highlight_options").array().notNull().default(sql`'{bar,headtext}'::text[]`),
  // PDA rules (Settings → PDA, lib/pdaRules.ts).
  // Which units the PDA offers for typing a quantity when picking / shipping:
  // "STORAGE" (the product's storage unit, e.g. Pallet) and / or "PRIMARY"
  // (its primary unit, e.g. Carton). Unit names come from each product's
  // category. A product with no storage unit always gets the primary unit.
  pdaPickUnits: text("pda_pick_units").array().notNull().default(sql`'{STORAGE,PRIMARY}'::text[]`),
  pdaShipUnits: text("pda_ship_units").array().notNull().default(sql`'{PRIMARY}'::text[]`),
  // Strict mode: only while on are the per-activity maximums below enforced.
  pdaStrictMode: boolean("pda_strict_mode").notNull().default(false),
  // Most one pick / one ship may move, counted in pdaMax*Basis: "STORAGE"
  // (e.g. 1 = one pallet = that product's cartons per pallet) or "PRIMARY"
  // (e.g. 50 = 50 cartons). Null = no maximum.
  pdaMaxPickQty: integer("pda_max_pick_qty"),
  pdaMaxPickBasis: text("pda_max_pick_basis").notNull().default("STORAGE"),
  pdaMaxShipQty: integer("pda_max_ship_qty"),
  pdaMaxShipBasis: text("pda_max_ship_basis").notNull().default("STORAGE"),
  // What a scanned / typed product code on the PDA is matched against:
  // any of "SKU", "LEGACY_SKU", "BARCODE" (carton barcode + extra barcodes).
  itemLookupFields: text("item_lookup_fields").array().notNull().default(sql`'{SKU,LEGACY_SKU,BARCODE}'::text[]`),
});

export const appVersion = pgTable("app_version", {
  id: serial("id").primaryKey(),
  versionCode: integer("version_code").notNull(),
  versionName: text("version_name").notNull(),
  apkUrl: text("apk_url").notNull(),
  releaseNotes: text("release_notes"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const pageLabels = pgTable("page_labels", {
  id: serial("id").primaryKey(),
  page: text("page").notNull(),
  key: text("key").notNull(),
  textEn: text("text_en"),
  textId: text("text_id"),
  textZh: text("text_zh"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  pageKeyUnique: unique("page_labels_page_key_unique").on(table.page, table.key),
}));
