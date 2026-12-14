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
import HighlightSettings from "./HighlightSettings";
import type { HighlightOption } from "@/lib/highlightOptions";
import PdaRulesSettings, { PDA_RULES_LABELS, type PdaRulesInitial } from "./PdaRulesSettings";
import DefaultLocationsSetting, { MarkingSetting, type WarehouseDefaults } from "./DefaultLocationsSetting";
import { useCan } from "@/lib/AccessContext";
import { usePageLabels } from "@/lib/hooks/usePageLabels";
import { formatOfficeHour } from "@/lib/officeDay";
import { OFFICE_HOUR_SETTINGS_LABELS } from "@/lib/dashboardLabels";
import type { StockOpnameCycle } from "@/lib/stockOpnameCycle";
import { SETTINGS_TABS, settingsEditKey, settingsViewKey, type SettingsTab } from "@/lib/settingsTabs";
import { SETTINGS_FORM_LABELS as FALLBACK_LABELS } from "@/lib/labels/settingsLabels";

// Settings: a grouped tab menu on the left, the open tab on the right.
// Each tab has its own view / edit permission (lib/settingsTabs.ts, set on
// /permissions): no view → the tab isn't listed; view only → shown
// read-only. The open tab is kept in the URL (?tab=…) so a refresh or a
// shared link lands on it.
// These tabs explain themselves inside their own card, so the header shows
// just the title.
const SELF_DESCRIBED_TABS = new Set<SettingsTab>(["stockColumns", "locationStockCards", "translations"]);

type StockRuleKey =
  | "allowDefaultCodeTransactions"
  | "automaticInbound"
  | "allowDefaultPicking"
  | "allowNegativeFloorStock"
  | "allowNegativeRackStock";

export default function SettingsForm({
  initial,
  warehouses,
  initialTab,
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
  initialTab: string | null;
}) {
  const can = useCan();
  const labels = usePageLabels("settings_page", FALLBACK_LABELS);
  const cardLabels = usePageLabels("settings_page", LOCATION_STOCK_CARDS_LABELS);
  const pdaLabels = usePageLabels("settings_page", PDA_RULES_LABELS);

  // Tab names come from the translatable labels the tabs always used.
  const tabLabel: Record<SettingsTab, string> = {
    general: labels.general,
    locations: labels.locations_marking,
    pda: pdaLabels.pda_rules,
    appearance: labels.appearance,
    stockColumns: labels.stock_columns,
    locationStockCards: cardLabels.location_stock_cards,
    translations: labels.translations,
  };

  const tabs = SETTINGS_TABS.map((t) => {
    const canEdit = can(settingsEditKey(t.key));
    return { ...t, canEdit, canView: canEdit || can(settingsViewKey(t.key)) };
  }).filter((t) => t.canView);

  const [selected, setSelected] = useState<string | null>(initialTab);
  const active = tabs.find((t) => t.key === selected) ?? tabs[0];

  function selectTab(tab: SettingsTab) {
    setSelected(tab);
    // Keep it in the URL without a navigation (no refetch, no scroll jump).
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }

  if (!active) {
    return (
      <div className="max-w-2xl">
        <PageHeader title={labels.page_header} description={labels.header_description} />
        <div className="border border-zinc-800 rounded-lg p-8 text-center text-sm text-zinc-400">{labels.no_tabs}</div>
      </div>
    );
  }

  const readOnly = !active.canEdit;
  const groups = Array.from(new Set(tabs.map((t) => t.group)));

  return (
    <div className="max-w-6xl">
      <PageHeader title={labels.page_header} description={labels.header_description} />

      <div className="flex flex-col md:flex-row gap-6 md:gap-8">
        {/* Tab menu: a column on wide screens, a scrolling row on narrow ones. */}
        <nav className="md:w-56 shrink-0">
          <div className="flex md:flex-col gap-1 md:gap-4 overflow-x-auto pb-2 md:pb-0 border-b border-zinc-800 md:border-0">
            {groups.map((group) => (
              <div key={group} className="flex md:flex-col gap-1 shrink-0">
                <div className="hidden md:block px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  {group === "Operations" ? labels.group_operations : labels.group_display}
                </div>
                {tabs
                  .filter((t) => t.group === group)
                  .map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => selectTab(t.key)}
                      aria-current={t.key === active.key ? "page" : undefined}
                      className={
                        t.key === active.key
                          ? "nav-current text-left px-3 py-2 rounded-md text-sm whitespace-nowrap"
                          : "text-left px-3 py-2 rounded-md text-sm whitespace-nowrap text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800/80 transition-colors"
                      }
                    >
                      {tabLabel[t.key]}
                      {!t.canEdit && <span className="ml-2 text-[10px] text-zinc-400">({labels.view_only})</span>}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </nav>

        <section className="flex-1 min-w-0 max-w-3xl">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-zinc-50">{tabLabel[active.key]}</h2>
              {!SELF_DESCRIBED_TABS.has(active.key) && (
                <p className="text-sm text-zinc-400 mt-0.5">{labels[`tab_description_${active.key}`]}</p>
              )}
            </div>
            {readOnly && (
              <span
                title={labels.view_only_hint}
                className="shrink-0 text-[11px] font-medium uppercase tracking-wide px-2 py-1 rounded-md bg-zinc-800 text-zinc-200 border border-zinc-600"
              >
                {labels.view_only}
              </span>
            )}
          </div>

          {active.key === "general" && <GeneralTab initial={initial} readOnly={readOnly} />}

          {active.key === "locations" && (
            <div className="space-y-4">
              <DefaultLocationsSetting readOnly={readOnly} warehouses={warehouses} />
              <MarkingSetting readOnly={readOnly} initialEnabled={initial.markingEnabled} />
            </div>
          )}

          {active.key === "pda" && <PdaRulesSettings readOnly={readOnly} initial={initial.pdaRules} />}

          {active.key === "appearance" && (
            <div className="space-y-4">
              <AccentColorSetting readOnly={readOnly} initial={initial.accentColor} />
              <BorderColorSetting readOnly={readOnly} initial={initial.borderColor} />
              <HighlightSettings readOnly={readOnly} initial={initial.highlightOptions} />
            </div>
          )}

          {active.key === "stockColumns" && (
            <StockColumnsSettings
              readOnly={readOnly}
              warehouses={warehouses.map(({ id, name, isActive }) => ({ id, name, isActive }))}
            />
          )}

          {active.key === "locationStockCards" && <LocationStockCardsSettings readOnly={readOnly} />}

          {active.key === "translations" && <PageLabelsSettings readOnly={readOnly} />}
        </section>
      </div>
    </div>
  );
}

function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-zinc-400 text-sm mt-1">{description}</p>
    </header>
  );
}

// A titled group of settings inside a tab.
function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

// ------------------------------------------------------------
// General tab
// ------------------------------------------------------------

function GeneralTab({
  initial,
  readOnly,
}: {
  initial: React.ComponentProps<typeof SettingsForm>["initial"];
  readOnly: boolean;
}) {
  const labels = usePageLabels("settings_page", FALLBACK_LABELS);

  // On / off stock rules, saved one at a time.
  const [rules, setRules] = useState<Record<StockRuleKey, boolean>>({
    allowDefaultCodeTransactions: initial.allowDefaultCodeTransactions,
    automaticInbound: initial.automaticInbound,
    allowDefaultPicking: initial.allowDefaultPicking,
    allowNegativeFloorStock: initial.allowNegativeFloorStock,
    allowNegativeRackStock: initial.allowNegativeRackStock,
  });
  const [savingRule, setSavingRule] = useState<StockRuleKey | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  async function toggleRule(key: StockRuleKey) {
    const next = !rules[key];
    setRules((r) => ({ ...r, [key]: next }));
    setSavingRule(key);
    setRuleError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to save");
    } catch (err) {
      setRules((r) => ({ ...r, [key]: !next }));
      setRuleError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingRule(null);
    }
  }

  const stockRules: { key: StockRuleKey; label: string; description: string }[] = [
    { key: "allowDefaultCodeTransactions", label: labels.allow_default, description: labels.allow_default_description },
    { key: "automaticInbound", label: labels.automatic_inbound, description: labels.automatic_inbound_description },
    // Hidden for now (still saved by the API if sent):
    //   automaticInboundFromRack — automatic inbound for pallets already on a rack
    //   allowUntrackedOutbound   — log outbound on a location with zero tracked stock
    { key: "allowDefaultPicking", label: labels.default_picking, description: labels.default_picking_description },
    {
      key: "allowNegativeFloorStock",
      label: labels.allow_negative_floor,
      description: labels.allow_negative_floor_description,
    },
    { key: "allowNegativeRackStock", label: labels.default_move, description: labels.default_move_description },
  ];

  return (
    <div className="space-y-8">
      <SettingsSection title={labels.section_operations}>
        <OperationsFreezeSetting readOnly={readOnly} initial={initial.operationsFrozen} />
        <AdjustmentApprovalSetting readOnly={readOnly} initial={initial.adjustmentApprovalRequired} />
      </SettingsSection>

      <SettingsSection title={labels.section_dates}>
        <OfficeHourSetting readOnly={readOnly} initialMinutes={initial.officeDayStartMinutes} />
        <OpnameCycleSetting readOnly={readOnly} initial={initial.opnameCycle} />
        <LedgerStartSetting
          readOnly={readOnly}
          initialIso={initial.ledgerStartAt}
          initialIsDefault={initial.ledgerStartIsDefault}
        />
      </SettingsSection>

      <SettingsSection title={labels.section_stock_rules}>
        <div className="border border-zinc-800 rounded-lg bg-zinc-900/30">
          {stockRules.map((rule) => (
            <ToggleRow
              key={rule.key}
              label={rule.label}
              description={rule.description}
              on={rules[rule.key]}
              disabled={readOnly || savingRule !== null}
              onToggle={() => toggleRule(rule.key)}
            />
          ))}
        </div>
        {ruleError && <p className="text-xs text-red-400">{ruleError}</p>}
      </SettingsSection>
    </div>
  );
}

// One on / off setting as a row of a list (rows are separated by a line).
function ToggleRow({
  label,
  description,
  on,
  disabled,
  onToggle,
}: {
  label: string;
  description: string;
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4 border-t border-zinc-800 first:border-t-0">
      <div>
        <div className="text-sm font-medium text-zinc-100">{label}</div>
        <p className="text-xs text-zinc-400 mt-1 max-w-md">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        disabled={disabled}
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
  const labels = usePageLabels("settings_page");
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
      <p className="text-xs text-zinc-400 mt-1 max-w-md">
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
          <button onClick={() => save(null)} disabled={saving} className="btn-secondary px-3 py-1.5 rounded-md text-sm">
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
      <p className="text-xs text-zinc-400 mt-1 max-w-md">{labels.office_hour_description}</p>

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
        <span className="text-zinc-400">:</span>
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
        <span className="text-xs text-zinc-400">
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
