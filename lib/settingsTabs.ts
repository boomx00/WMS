// The Settings page's tabs and their permissions. Safe to import anywhere.
//
// Each tab has two actions on /permissions (lib/pages.ts builds them from
// this list):
//   settings.<tab>.view — the tab shows, read-only
//   settings.<tab>.edit — the tab can be changed (implies view)
// A role with neither doesn't see the tab. Manager has everything.
// Edits are enforced in the API routes each tab saves through, for every
// client (web and PDA) — see SETTINGS_FIELD_TAB and the routes that call
// settingsEditKey().

export const SETTINGS_TABS = [
  {
    key: "general",
    group: "Operations",
    label: "General",
    description: "Operations freeze, adjustment approval, office day, stock opname cycle, ledger start and stock rules.",
  },
  {
    key: "locations",
    group: "Operations",
    label: "Locations & Marking",
    description: "Each warehouse's default receiving and staging locations, and SO marking.",
  },
  {
    key: "pda",
    group: "Operations",
    label: "PDA Rules",
    description: "Units, maximums and product-code matching on the PDA.",
  },
  {
    key: "appearance",
    group: "Display",
    label: "Appearance",
    description: "Accent color, border color and how opened rows are highlighted.",
  },
  {
    key: "stockColumns",
    group: "Display",
    label: "Stock Columns",
    description: "The columns of Total Stock.",
  },
  {
    key: "locationStockCards",
    group: "Display",
    label: "Location Stock Cards",
    description: "The summary cards at the top of Location Stock.",
  },
  {
    key: "translations",
    group: "Display",
    label: "Translations",
    description: "Custom labels for every page, in each language.",
  },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["key"];

export type SettingsActionKey = `settings.${SettingsTab}.${"view" | "edit"}`;

export const settingsViewKey = (tab: SettingsTab): SettingsActionKey => `settings.${tab}.view`;
export const settingsEditKey = (tab: SettingsTab): SettingsActionKey => `settings.${tab}.edit`;

const TAB_KEYS = new Set<string>(SETTINGS_TABS.map((t) => t.key));
export function isSettingsTab(value: unknown): value is SettingsTab {
  return typeof value === "string" && TAB_KEYS.has(value);
}

// PATCH /api/settings: which tab each field belongs to. A request needs
// the edit permission of every tab whose fields it changes.
export const SETTINGS_FIELD_TAB: Record<string, SettingsTab> = {
  // General
  allowDefaultCodeTransactions: "general",
  automaticInbound: "general",
  automaticInboundFromRack: "general",
  allowUntrackedOutbound: "general",
  allowDefaultPicking: "general",
  allowNegativeFloorStock: "general",
  allowNegativeRackStock: "general",
  operationsFrozen: "general",
  adjustmentApprovalRequired: "general",
  ledgerStartAt: "general",
  officeDayStartMinutes: "general",
  opnameCycleType: "general",
  opnameCycleStartDay: "general",
  // Locations & Marking
  markingEnabled: "locations",
  // PDA Rules
  pdaStrictMode: "pda",
  pdaPickUnits: "pda",
  pdaShipUnits: "pda",
  pdaMaxPickQty: "pda",
  pdaMaxShipQty: "pda",
  pdaMaxPickBasis: "pda",
  pdaMaxShipBasis: "pda",
  itemLookupFields: "pda",
  // Appearance
  accentColor: "appearance",
  borderColor: "appearance",
  highlightOptions: "appearance",
};
