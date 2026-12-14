"use client";

import { useState } from "react";
import PageLabelsSettings from "./PageLabelsSettings";
import StockColumnsSettings from "./StockColumnsSettings";
import LocationStockCardsSettings, { LOCATION_STOCK_CARDS_LABELS } from "./LocationStockCardsSettings";
import OpnameCycleSetting from "./OpnameCycleSetting";
import OperationsFreezeSetting from "./OperationsFreezeSetting";
import AdjustmentApprovalSetting from "./AdjustmentApprovalSetting";
import AccentColorSetting from "./AccentColorSetting";
import BorderColorSetting from "./BorderColorSetting";
import HighlightSettings, { HIGHLIGHT_LABELS } from "./HighlightSettings";
import type { HighlightOption } from "@/lib/highlightOptions";
import PdaRulesSettings, { PDA_RULES_LABELS, type PdaRulesInitial } from "./PdaRulesSettings";
import DefaultLocationsSetting, { MarkingSetting, type WarehouseDefaults } from "./DefaultLocationsSetting";
import { useCan } from "@/lib/AccessContext";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { formatOfficeHour } from "@/lib/officeDay";
import { OFFICE_HOUR_SETTINGS_LABELS } from "@/lib/dashboardLabels";
import type { StockOpnameCycle } from "@/lib/stockOpnameCycle";
export default function SettingsForm({
  initial,
  warehouses,
}: {
  initial: {
    allowDefaultCodeTransactions: boolean;
    automaticInbound: boolean;
    automaticInboundFromRack: boolean;
    allowUntrackedOutbound: boolean;
    allowDefaultPicking: boolean;
    allowNegativeFloorStock: boolean;
    allowNegativeRackStock: boolean;
    ledgerStartAt: string; // ISO, UTC
    ledgerStartIsDefault: boolean;
    markingEnabled: boolean;
    operationsFrozen: boolean;
    adjustmentApprovalRequired: boolean;
    accentColor: string; // #rrggbb
    borderColor: string; // #rrggbb
    highlightOptions: HighlightOption[];
    officeDayStartMinutes: number; // minutes after midnight WIB, 420 = 07:00
    opnameCycle: StockOpnameCycle;
    pdaRules: PdaRulesInitial;
  };
  warehouses: WarehouseDefaults[];
}) {
  const [activeTab, setActiveTab] = useState<
    "general" | "locations" | "pda" | "stockColumns" | "locationStockCards" | "translations" | "appearance"
  >("general");
  const cardLabels = usePageLabels("settings_page", LOCATION_STOCK_CARDS_LABELS);
  const pdaLabels = usePageLabels("settings_page", PDA_RULES_LABELS);
  const canEdit = useCan()("settings.edit");
  const appearanceLabels = usePageLabels("settings_page", { ...HIGHLIGHT_LABELS, appearance: "Appearance" });

  const [allowDefaultCode, setAllowDefaultCode] = useState(initial.allowDefaultCodeTransactions);
  const [automaticInbound, setAutomaticInbound] = useState(initial.automaticInbound);
  const [automaticInboundFromRack, setAutomaticInboundFromRack] = useState(
    initial.automaticInboundFromRack
  );
  const [allowUntrackedOutbound, setAllowUntrackedOutbound] = useState(initial.allowUntrackedOutbound);
  const [allowDefaultPicking, setAllowDefaultPicking] = useState(initial.allowDefaultPicking);
  const [allowNegativeFloorStock, setAllowNegativeFloorStock] = useState(initial.allowNegativeFloorStock);
  const [allowNegativeRackStock, setAllowNegativeRackStock] = useState(initial.allowNegativeRackStock);
  const [saving, setSaving] = useState(false);
  const labels = usePageLabels("settings_page")
  async function updateSetting(key: string, value: boolean) {
    setSaving(true);
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: value }),
    });
    setSaving(false);
  }

  return (
    <div className="max-w-2xl">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">{labels.page_header}</h1>
        <p className="text-zinc-500 text-sm mt-1">
          {labels.header_description}
        </p>
      </header>
      <div className="flex flex-wrap gap-x-1 mb-6 border-b border-zinc-800">
        <TabButton label={labels.general} active={activeTab === "general"} onClick={() => setActiveTab("general")} />
        <TabButton
          label={labels.locations_marking}
          active={activeTab === "locations"}
          onClick={() => setActiveTab("locations")}
        />
        <TabButton label={pdaLabels.pda_rules} active={activeTab === "pda"} onClick={() => setActiveTab("pda")} />
        <TabButton
          label={appearanceLabels.appearance}
          active={activeTab === "appearance"}
          onClick={() => setActiveTab("appearance")}
        />
        <TabButton
          label={labels.stock_columns}
          active={activeTab === "stockColumns"}
          onClick={() => setActiveTab("stockColumns")}
        />
        <TabButton
          label={cardLabels.location_stock_cards}
          active={activeTab === "locationStockCards"}
          onClick={() => setActiveTab("locationStockCards")}
        />
        <TabButton
          label={labels.translations}
          active={activeTab === "translations"}
          onClick={() => setActiveTab("translations")}
        />
      </div>

      {activeTab === "appearance" ? (
        <div className="space-y-4">
          {!canEdit && (
            <p className="text-xs text-zinc-500 border border-zinc-800 rounded-md px-3 py-2">
              {labels.access_information}
            </p>
          )}
          <AccentColorSetting readOnly={!canEdit} initial={initial.accentColor} />
          <BorderColorSetting readOnly={!canEdit} initial={initial.borderColor} />
          <HighlightSettings readOnly={!canEdit} initial={initial.highlightOptions} />
        </div>
      ) : activeTab === "translations" ? (
        <PageLabelsSettings readOnly={!canEdit} />
      ) : activeTab === "pda" ? (
        <div className="space-y-4">
          {!canEdit && (
            <p className="text-xs text-zinc-500 border border-zinc-800 rounded-md px-3 py-2">
              {labels.access_information}
            </p>
          )}
          <PdaRulesSettings readOnly={!canEdit} initial={initial.pdaRules} />
        </div>
      ) : activeTab === "locationStockCards" ? (
        <LocationStockCardsSettings readOnly={!canEdit} />
      ) : activeTab === "stockColumns" ? (
        <StockColumnsSettings
          readOnly={!canEdit}
          warehouses={warehouses.map(({ id, name, isActive }) => ({ id, name, isActive }))}
        />
      ) : activeTab === "locations" ? (
        <div className="space-y-4">
          {!canEdit && (
            <p className="text-xs text-zinc-500 border border-zinc-800 rounded-md px-3 py-2">
              {labels.access_information}
            </p>
          )}
          <DefaultLocationsSetting readOnly={!canEdit} warehouses={warehouses} />
          <MarkingSetting readOnly={!canEdit} initialEnabled={initial.markingEnabled} />
        </div>
      ) : (
        <div className="space-y-4">
          {!canEdit && (
            <p className="text-xs text-zinc-500 border border-zinc-800 rounded-md px-3 py-2">
              {labels.access_information}
            </p>
          )}
          <OperationsFreezeSetting readOnly={!canEdit} initial={initial.operationsFrozen} />

          <AdjustmentApprovalSetting readOnly={!canEdit} initial={initial.adjustmentApprovalRequired} />

          <OfficeHourSetting readOnly={!canEdit} initialMinutes={initial.officeDayStartMinutes} />

          <OpnameCycleSetting readOnly={!canEdit} initial={initial.opnameCycle} />

          <LedgerStartSetting
            readOnly={!canEdit}
            initialIso={initial.ledgerStartAt}
            initialIsDefault={initial.ledgerStartIsDefault}
          />

          <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{labels.allow_default}</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  {labels.allow_default_description}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !allowDefaultCode;
                  setAllowDefaultCode(next);
                  updateSetting("allowDefaultCodeTransactions", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  allowDefaultCode ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    allowDefaultCode ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{labels.automatic_inbound}</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  {labels.automatic_inbound_description}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !automaticInbound;
                  setAutomaticInbound(next);
                  updateSetting("automaticInbound", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  automaticInbound ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    automaticInbound ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div>
{/* 
          <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{labels.automatic_inbound}</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  Same as above, but for pallets already sitting on a rack that
                  were never scanned in. Applies when moving Rack → Floor or
                  Rack → Rack. Turn off once existing rack stock is migrated.
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !automaticInboundFromRack;
                  setAutomaticInboundFromRack(next);
                  updateSetting("automaticInboundFromRack", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  automaticInboundFromRack ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    automaticInboundFromRack ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div> */}

          {/* <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">Allow untracked outbound</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  Lets staff log an outbound scan for a location with zero
                  tracked stock, without affecting any stock numbers — for
                  recording activity on cells that were never stock-counted.
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !allowUntrackedOutbound;
                  setAllowUntrackedOutbound(next);
                  updateSetting("allowUntrackedOutbound", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  allowUntrackedOutbound ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    allowUntrackedOutbound ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div> */}

          <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{labels.default_picking}</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  {labels.default_picking_description}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !allowDefaultPicking;
                  setAllowDefaultPicking(next);
                  updateSetting("allowDefaultPicking", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  allowDefaultPicking ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    allowDefaultPicking ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{labels.allow_negative_floor}</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  {labels.allow_negative_floor_description}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !allowNegativeFloorStock;
                  setAllowNegativeFloorStock(next);
                  updateSetting("allowNegativeFloorStock", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  allowNegativeFloorStock ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    allowNegativeFloorStock ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">{labels.default_move}</div>
                <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                  {labels.default_move_description}
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !allowNegativeRackStock;
                  setAllowNegativeRackStock(next);
                  updateSetting("allowNegativeRackStock", next);
                }}
                disabled={saving || !canEdit}
                className={`relative w-12 h-7 disabled:cursor-not-allowed rounded-full transition-colors shrink-0 ml-4 ${
                  allowNegativeRackStock ? "bg-amber-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    allowNegativeRackStock ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// The ledger start is stored in UTC but entered/shown in WIB (UTC+7), the
// same way the old hard-coded LEDGER_START_AT was described.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function isoToWibInput(iso: string): string {
  return new Date(new Date(iso).getTime() + WIB_OFFSET_MS).toISOString().slice(0, 16);
}

function wibInputToIso(value: string): string | null {
  const d = new Date(`${value}:00.000+07:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function LedgerStartSetting({
  initialIso,
  initialIsDefault,
  readOnly,
}: {
  initialIso: string;
  initialIsDefault: boolean;
  readOnly: boolean;
}) {
  const [savedIso, setSavedIso] = useState(initialIso);
  const [isDefault, setIsDefault] = useState(initialIsDefault);
  const [value, setValue] = useState(isoToWibInput(initialIso));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const dirty = value !== isoToWibInput(savedIso);
const labels = usePageLabels("settings_page")
  async function save(ledgerStartAt: string | null) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ledgerStartAt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save");
      const nextIso = new Date(data.ledgerStartAt).toISOString();
      setSavedIso(nextIso);
      setValue(isoToWibInput(nextIso));
      setIsDefault(ledgerStartAt === null);
      setMessage({ kind: "ok", text: "Saved" });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Failed to save" });
    } finally {
      setSaving(false);
    }
  }

  function handleSave() {
    const iso = wibInputToIso(value);
    if (!iso) {
      setMessage({ kind: "error", text: "Pick a valid date and time" });
      return;
    }
    save(iso);
  }

  return (
    <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
      <div className="text-sm font-medium">{labels.ledger_start}</div>
      <p className="text-xs text-zinc-500 mt-1 max-w-sm">
        Total Stock ledgers (per SKU and per location) begin at this moment,
        with an opening balance computed back from live stock. Events before
        it are not shown. Time is WIB (UTC+7).
        {isDefault && " Currently using the built-in default."}
      </p>

      <div className="flex flex-wrap items-center gap-2 mt-4">
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setMessage(null);
          }}
          disabled={readOnly}
          className="px-3 py-1.5 rounded-md bg-zinc-800 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-500 [color-scheme:dark] disabled:opacity-60"
        />
        {!readOnly && (
        <button
          onClick={handleSave}
          disabled={saving || !dirty || !value}
          className="px-3 py-1.5 rounded-md bg-amber-500 text-zinc-950 text-sm font-medium disabled:opacity-40"
        >
          {saving ? "Saving…" : labels.save}
        </button>
        )}
        {!readOnly && !isDefault && (
          <button
            onClick={() => save(null)}
            disabled={saving}
            className="px-3 py-1.5 rounded-md border border-zinc-700 text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-40"
          >
            {labels.reset}
          </button>
        )}
        {message && (
          <span className={`text-xs ${message.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}>
            {message.text}
          </span>
        )}
      </div>
    </div>
  );
}

// Office hour: when the Dashboard's office day starts (WIB). Each day runs
// from this time to the same time the next day, e.g. 07:00 → 07:00.
const OFFICE_HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const OFFICE_MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function OfficeHourSetting({ initialMinutes, readOnly }: { initialMinutes: number; readOnly: boolean }) {
  const labels = usePageLabels("settings_page", OFFICE_HOUR_SETTINGS_LABELS);
  const [saved, setSaved] = useState(initialMinutes);
  const [hour, setHour] = useState(Math.floor(initialMinutes / 60));
  const [minute, setMinute] = useState(initialMinutes % 60);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const value = hour * 60 + minute;
  const dirty = value !== saved;

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ officeDayStartMinutes: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save");
      setSaved(data.officeDayStartMinutes ?? value);
      setMessage({ kind: "ok", text: labels.office_hour_saved });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Failed to save" });
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "px-2 py-1.5 rounded-md bg-zinc-800 border border-zinc-700 text-sm text-zinc-100 focus:outline-none focus:border-amber-500 disabled:opacity-60";

  return (
    <div className="border border-zinc-800 rounded-lg p-5 bg-zinc-900/30">
      <div className="text-sm font-medium">{labels.office_hour}</div>
      <p className="text-xs text-zinc-500 mt-1 max-w-sm">{labels.office_hour_description}</p>

      <div className="flex flex-wrap items-center gap-2 mt-4">
        <select
          value={hour}
          onChange={(e) => {
            setHour(Number(e.target.value));
            setMessage(null);
          }}
          disabled={readOnly}
          aria-label="Hour (24-hour)"
          className={fieldClass}
        >
          {OFFICE_HOURS.map((h, i) => (
            <option key={h} value={i}>
              {h}
            </option>
          ))}
        </select>
        <span className="text-zinc-500">:</span>
        <select
          value={minute}
          onChange={(e) => {
            setMinute(Number(e.target.value));
            setMessage(null);
          }}
          disabled={readOnly}
          aria-label="Minute"
          className={fieldClass}
        >
          {OFFICE_MINUTES.map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </select>
        <span className="text-xs text-zinc-500">
          → {formatOfficeHour(value)} {labels.office_hour_next_day}
        </span>
        {!readOnly && (
          <button
            onClick={handleSave}
            disabled={saving || !dirty}
            className="px-3 py-1.5 rounded-md bg-amber-500 text-zinc-950 text-sm font-medium disabled:opacity-40"
          >
            {saving ? "Saving…" : labels.save}
          </button>
        )}
        {message && (
          <span className={`text-xs ${message.kind === "ok" ? "text-emerald-400" : "text-red-400"}`}>
            {message.text}
          </span>
        )}
      </div>
    </div>
  );
}

function TabButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 -mb-px transition-colors ${
        active
          ? "border-amber-500 text-amber-300 bg-amber-500/15 rounded-t-md font-medium"
          : "border-transparent text-zinc-500 hover:text-zinc-300"
      }`}
    >
      {label}
    </button>
  );
}