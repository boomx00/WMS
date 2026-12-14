import { db } from "@/lib/db";
import { settings } from "@/db/schema";
import { DEFAULT_LEDGER_START_AT } from "@/lib/ledger";
import { DEFAULT_OFFICE_DAY_START_MINUTES } from "@/lib/officeDay";
import { cleanStockOpnameCycle } from "@/lib/stockOpnameCycle";
import { getPurposeLocations } from "@/lib/locationRules";
import { getWarehouses } from "@/lib/warehouses";
import { getPdaRules } from "@/lib/pdaRules";
import { DEFAULT_ACCENT, DEFAULT_BORDER } from "@/lib/accentColor";
import { DEFAULT_HIGHLIGHTS, cleanHighlights } from "@/lib/highlightOptions";
import type { WarehouseDefaults } from "./DefaultLocationsSetting";
import SettingsForm from "./SettingsForm";

export const dynamic = "force-dynamic";

async function getSettings() {
  const [[row], pdaRules] = await Promise.all([db.select().from(settings).limit(1), getPdaRules(db)]);
  return {
    pdaRules,
    allowDefaultCodeTransactions: row?.allowDefaultCodeTransactions ?? true,
    automaticInbound: row?.automaticInbound ?? false,
    automaticInboundFromRack: row?.automaticInboundFromRack ?? false,
    allowUntrackedOutbound: row?.allowUntrackedOutbound ?? false,
    allowDefaultPicking: row?.allowDefaultPicking ?? true,
    allowNegativeFloorStock: row?.allowNegativeFloorStock ?? false,
    allowNegativeRackStock: row?.allowNegativeRackStock ?? false,
    // Passed as an ISO string so the client component gets a plain value.
    ledgerStartAt: (row?.ledgerStartAt ?? DEFAULT_LEDGER_START_AT).toISOString(),
    ledgerStartIsDefault: !row?.ledgerStartAt,
    markingEnabled: row?.markingEnabled ?? true,
    operationsFrozen: row?.operationsFrozen ?? false,
    adjustmentApprovalRequired: row?.adjustmentApprovalRequired ?? true,
    accentColor: row?.accentColor ?? DEFAULT_ACCENT,
    borderColor: row?.borderColor ?? DEFAULT_BORDER,
    highlightOptions: cleanHighlights(row?.highlightOptions) ?? DEFAULT_HIGHLIGHTS,
    officeDayStartMinutes: row?.officeDayStartMinutes ?? DEFAULT_OFFICE_DAY_START_MINUTES,
    opnameCycle: cleanStockOpnameCycle(row?.opnameCycleType, row?.opnameCycleStartDay),
  };
}

// Each warehouse, its PDA-picker defaults, and the locations of that
// warehouse each default can be chosen from.
async function getWarehouseDefaults(): Promise<WarehouseDefaults[]> {
  const [all, receiving, staging] = await Promise.all([
    getWarehouses(db),
    getPurposeLocations(db, "receiving"),
    getPurposeLocations(db, "staging"),
  ]);
  const option = (l: { id: number; code: string }) => ({ id: l.id, code: l.code });
  return all.map((w) => ({
    id: w.id,
    name: w.name,
    isActive: w.isActive,
    defaultReceivingLocationId: w.defaultReceivingLocationId,
    defaultStagingLocationId: w.defaultStagingLocationId,
    receiving: receiving.filter((l) => l.warehouseId === w.id).map(option),
    staging: staging.filter((l) => l.warehouseId === w.id).map(option),
  }));
}

// ?tab=appearance opens that tab (if the role may view it).
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [current, warehouses, { tab }] = await Promise.all([getSettings(), getWarehouseDefaults(), searchParams]);

  return (
    <div className="p-8">
      <SettingsForm initial={current} warehouses={warehouses} initialTab={tab ?? null} />
    </div>
  );
}
