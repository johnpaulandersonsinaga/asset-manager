import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { fitImageForUpload } from "./imageShrink";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api } from "./api";
import type { Actions } from "../../server/src/actions";
import { useJournal, type StateData } from "./journal";
import { formatValue } from "../../server/src/engine";
import { DEFAULT_HEADER_SETTINGS, headerBarStyle, useHeaderSettings, type HeaderSettings } from "./headerColors";
import { PageHead, usePanelToggle } from "./PageHead";
import { DEFAULT_SHELL_SETTINGS, shellVars, useShellSettings, type ShellSettings } from "./shellStyle";
import { DEFAULT_TABLE_SETTINGS, tableVars, useTableSettings, type TableSettings } from "./tableStyle";
import {
BACKGROUND_OPTIONS,
BACKGROUND_SIZE_OPTIONS,
DEFAULT_BACKGROUND_CHOICE,
DEFAULT_BACKGROUND_SIZE,
builtinBackgroundUrl,
useBackgroundData,
type BackgroundChoice,
type BackgroundData,
type BackgroundSize,
} from "./background";
import {
describeUnit,
usePurchaseUnit,
type PurchaseUnitKind,
} from "./purchaseUnit";
import { BENCHMARKS, benchmarkDef, useBenchmarkId, type BenchmarkId } from "./benchmark";
import { ColorPicker } from "./ColorPicker";
import {
DEFAULT_DISPLAY_CURRENCIES,
DEFAULT_DISPLAY_EXCHANGES,
useDisplayPrefs,
type DisplayPrefsApi,
} from "./prefs";
import { ConfirmDialog, Field, IconCheck, IconChev, IconPlus, IconTrash, Modal, Notice } from "./ui";
import ashfallPreviewUrl from "./assets/ashfall-preview.jpg";
import snowfallPreviewUrl from "./assets/snowfall-preview.jpg";

const FIELDS = actionFields<typeof Actions>();

type NoticeState = { text: string; kind: "error" | "ok" | "info"; seq: number };

const titleCase = (s: string) =>
  s
    .split(" ")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");

export function SettingsView() {
  const { data, engine } = useJournal();
  const headerSettings = useHeaderSettings();
  const [generalOpen, toggleGeneral] = usePanelToggle("settings");
  const headerColor = headerSettings.color;
  const shellSettings = useShellSettings();
  const tableSettings = useTableSettings();
  const queryClient = useQueryClient();
  const purchaseUnit = usePurchaseUnit();
  const [unitKind, setUnitKind] = useState<PurchaseUnitKind | null>(null);
  const [lotSizeText, setLotSizeText] = useState<string | null>(null);
  const prefsApi = useDisplayPrefs(data?.refTable || []);
  const [buyFee, setBuyFee] = useState<string | null>(null);
  const [sellFee, setSellFee] = useState<string | null>(null);
  const [baseCcy, setBaseCcy] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState>({ text: "", kind: "info", seq: 0 });
  const [newProfile, setNewProfile] = useState("");
  const [newBase, setNewBase] = useState("IDR");
  const [renameOf, setRenameOf] = useState<string | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [deleteName, setDeleteName] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "fees" | "unit" | "fx" | "currencies" | "exchanges" | "headers" | "shell" | "tables" | "background" | "benchmark" | "newprofile" | { profile: string }>(null);
  const background = useBackgroundData().data ?? null;
  const benchmarkId = useBenchmarkId();
  const activeBenchmark = benchmarkDef(benchmarkId);

  const showNotice = (text: string, kind: NoticeState["kind"]) =>
    setNotice((prev) => ({ text, kind, seq: prev.seq + 1 }));
  const fail = (e: unknown) =>
    showNotice(e instanceof Error ? e.message : String(e), "error");
  const ok = (text: string) => showNotice(text, "ok");

  const settingsMutation = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error("Journal not loaded.");
      return await api.updateSettings({
        expectedRevision: data.revision,
        buyFeePct: buyFee !== null ? Number(buyFee) : undefined,
        sellFeePct: sellFee !== null ? Number(sellFee) : undefined,
        baseCurrency: baseCcy !== null ? baseCcy : undefined,
      });
    },
    onSuccess: () => {
      setBuyFee(null);
      setSellFee(null);
      setBaseCcy(null);
      setSheet(null);
      ok("Settings saved.");
    },
    onError: fail,
  });
  const unitMutation = useMutation({
    mutationFn: async () => {
      const size = Number(lotSizeText ?? String(purchaseUnit.lotSize));
      if (!Number.isInteger(size) || size < 1 || size > 1_000_000_000) {
        throw new Error("Lot size must be a whole number of shares (at least 1).");
      }
      return await api.savePurchaseUnit({
        unit: unitKind ?? purchaseUnit.unit,
        lotSize: size,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchaseUnit"] });
      setUnitKind(null);
      setLotSizeText(null);
      setSheet(null);
      ok("Order unit saved.");
    },
    onError: fail,
  });
  const switchMutation = useMutation({
    mutationFn: async (name: string) => await api.switchProfile({ name }),
    onSuccess: () => setSheet(null),
    onError: fail,
  });
  const createMutation = useMutation({
    mutationFn: async (args: { name: string; baseCurrency: string }) =>
      await api.createProfile(args),
    onSuccess: () => {
      setNewProfile("");
      setSheet(null);
      ok("Profile created. Switch to it from the list below.");
    },
    onError: fail,
  });
  const renameMutation = useMutation({
    mutationFn: async (args: { from: string; to: string }) => await api.renameProfile(args),
    onSuccess: () => {
      setRenameOf(null);
      setRenameTo("");
      setSheet(null);
      ok("Profile renamed.");
    },
    onError: fail,
  });
  const deleteMutation = useMutation({
    mutationFn: async (name: string) => await api.deleteProfile({ name }),
    onSuccess: () => {
      setDeleteName(null);
      setSheet(null);
      ok("Profile deleted.");
    },
    onError: fail,
  });


  const feeBaseOptions = useMemo(() => {
    if (!data) return [];
    const s = new Set(prefsApi.shownCurrencies);
    s.add(data.baseCurrency);
    return [...s].sort();
  }, [prefsApi.shownCurrencies, data]);

  if (!data) return null;

  const profileSheet = typeof sheet === "object" && sheet ? sheet.profile : null;
  const target = profileSheet ? data.profiles.find((p) => p.name === profileSheet) : undefined;

  return (
    <div>
      {}
      <div className="pf-top">
        <PageHead title="Settings" panelId="settings-general" open={generalOpen} onToggle={toggleGeneral}>
        <div className="set-tab-wrap">
          {}
          <section className="grp set-grp" aria-label="General settings">
            <button type="button" className="row" onClick={() => setSheet("benchmark")}>
              <span style={{ flex: 1 }}>
                <div className="t">Benchmark</div>
                <div className="sub">
                  {activeBenchmark
                    ? `${activeBenchmark.name} – ${activeBenchmark.region}`
                    : "Off"}
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("fees")}>
              <span style={{ flex: 1 }}>
                <div className="t">Fees and currency</div>
                <div className="sub">
                  Buy {formatValue(data.buyFeePct)}% · Sell {formatValue(data.sellFeePct)}% · {data.baseCurrency}
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("unit")}>
              <span style={{ flex: 1 }}>
                <div className="t">Order unit</div>
                <div className="sub">{describeUnit(purchaseUnit)}</div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("fx")}>
              <span style={{ flex: 1 }}>
                <div className="t">Exchange rates</div>
                <div className="sub">Rates for {prefsApi.shownCurrencies.length} currencies</div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("currencies")}>
              <span style={{ flex: 1 }}>
                <div className="t">Currencies</div>
                <div className="sub">
                  {prefsApi.shownCurrencies.length} of {prefsApi.baseCurrencies.length} currencies
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("exchanges")}>
              <span style={{ flex: 1 }}>
                <div className="t">Exchanges</div>
                <div className="sub">
                  {prefsApi.shownExchanges.length} of {data.refTable.length} exchanges
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("headers")}>
              <span style={{ flex: 1 }}>
                <div className="t">Header</div>
                <div className="sub">
                  {headerColor
                    ? `${headerColor} · ${Math.round(headerSettings.opacity)}% · ${Math.round(headerSettings.blur)}px blur`
                    : `Default gradient on every page · ${Math.round(headerSettings.opacity)}% · ${Math.round(headerSettings.blur)}px blur`}
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("shell")}>
              <span style={{ flex: 1 }}>
                <div className="t">Navbar</div>
                <div className="sub">
                  {shellSettings.color
                    ? `${shellSettings.color} · ${Math.round(shellSettings.opacity)}% · ${Math.round(shellSettings.blur)}px blur`
                    : `Default glass · ${Math.round(shellSettings.opacity)}% · ${Math.round(shellSettings.blur)}px blur`}
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("tables")}>
              <span style={{ flex: 1 }}>
                <div className="t">Panels</div>
                <div className="sub">
                  {tableSettings.color
                    ? `${tableSettings.color} · ${Math.round(tableSettings.opacity)}% · ${Math.round(tableSettings.blur)}px blur`
                    : `Default glass · ${Math.round(tableSettings.opacity)}% · ${Math.round(tableSettings.blur)}px blur`}
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
            <button type="button" className="row" onClick={() => setSheet("background")}>
              <span style={{ flex: 1 }}>
                <div className="t">Background</div>
                <div className="sub">
                  {background
                    ? BACKGROUND_OPTIONS.find((o) => o.id === background.choice)?.name ??
                      "Finance Doodle"
                    : "Finance Doodle"}
                </div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
          </section>
        </div>
        </PageHead>
      </div>
      <div className="stack">
        {notice.text && <Notice key={notice.seq} text={notice.text} kind={notice.kind} />}

        <div className="set-tab-wrap">
          {}
          <div className="set-label-tab lg-label-tab" style={headerBarStyle(headerSettings)}>Profiles</div>
          <section className="grp set-grp" aria-label="Profiles">
            {data.profiles.map((p) => (
              <button key={p.name} type="button" className="row" onClick={() => setSheet({ profile: p.name })}>
                <span style={{ flex: 1 }}>
                  <div className="t">{titleCase(p.name)}</div>
                  <div className="sub">
                    {p.trades.toLocaleString("en-US")} transactions
                    {p.firstDate ? ` · ${p.firstDate} – ${p.lastDate}` : ""}
                  </div>
                </span>
                {p.active ? <span className="ok"><IconCheck /></span> : <span className="chev"><IconChev /></span>}
              </button>
            ))}
            <button type="button" className="row" onClick={() => setSheet("newprofile")}>
              <span style={{ flex: 1 }}>
                <div className="t">New profile</div>
                <div className="sub">Start with an empty portfolio</div>
              </span>
              <span className="chev"><IconChev /></span>
            </button>
          </section>
          <div className="note">
            Switching profiles affects every tab connected to this journal. Reload any open desktop tab afterward.
          </div>
        </div>
      </div>

      {sheet === "fees" && (
        <Modal title="Fees and currency" onClose={() => setSheet(null)}>
          <div className="ax-row">
            <Field label="Buy fee %">
              <input
                {...FIELDS.updateSettings.buyFeePct}
                aria-label="Buy fee percent"
                inputMode="decimal"
                value={buyFee ?? String(data.buyFeePct)}
                onChange={(e) => setBuyFee(e.target.value)}
              />
            </Field>
            <Field label="Sell fee %">
              <input
                {...FIELDS.updateSettings.sellFeePct}
                aria-label="Sell fee percent"
                inputMode="decimal"
                value={sellFee ?? String(data.sellFeePct)}
                onChange={(e) => setSellFee(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Reporting currency">
            <select
              aria-label="Reporting currency"
              value={baseCcy ?? data.baseCurrency}
              onChange={(e) => setBaseCcy(e.target.value)}
            >
              {feeBaseOptions.map((ccy) => (
                <option key={ccy} value={ccy}>
                  {ccy}
                </option>
              ))}
            </select>
          </Field>
          <p className="hint">Fees apply to new trades only. Older trades keep their fee snapshot.</p>
          <button type="button" className="ax-btn pri" disabled={settingsMutation.isPending} onClick={() => settingsMutation.mutate()}>
            {settingsMutation.isPending ? "Saving…" : "Save settings"}
          </button>
        </Modal>
      )}

      {sheet === "unit" && (
        <Modal title="Order unit" onClose={() => setSheet(null)}>
          <p className="hint">
            Quantities are always entered and stored as shares. This setting only
            chooses how amounts are shown in Transactions and Active Positions.
          </p>
          <Field label="Unit used">
            <div className="pl" role="radiogroup" aria-label="Unit used">
              {(
                [
                  { value: "lot", label: "LOT" },
                  { value: "shares", label: "SHARES" },
                ] as { value: PurchaseUnitKind; label: string }[]
              ).map((o) => (
                <label key={o.value} className="ck">
                  <input
                    type="radio"
                    name="purchase-unit"
                    checked={(unitKind ?? purchaseUnit.unit) === o.value}
                    onChange={() => setUnitKind(o.value)}
                  />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </Field>
          <Field label="Conversion — 1 lot = … shares">
            <input
              {...FIELDS.savePurchaseUnit.lotSize}
              aria-label="Lot size in shares"
              inputMode="numeric"
              value={lotSizeText ?? String(purchaseUnit.lotSize)}
              onChange={(e) => setLotSizeText(e.target.value)}
            />
          </Field>
          <p className="hint">
            With LOT selected, every share amount is divided by this conversion
            (e.g. 200 shares shows as 2 lot when 1 lot = 100 shares).
          </p>
          <button
            type="button"
            className="ax-btn pri"
            disabled={unitMutation.isPending}
            onClick={() => unitMutation.mutate()}
          >
            {unitMutation.isPending ? "Saving…" : "Save"}
          </button>
        </Modal>
      )}

      {sheet === "fx" && (
        <FxSheet
          data={data}
          prefsApi={prefsApi}
          onClose={() => setSheet(null)}
          notify={ok}
          fail={fail}
        />
      )}

      {sheet === "currencies" && (
        <CurrenciesSheet
          prefsApi={prefsApi}
          symbols={engine?.CCY_SYMBOL ?? {}}
          onClose={() => setSheet(null)}
          notify={(text, kind) => showNotice(text, kind)}
        />
      )}

      {sheet === "exchanges" && (
        <ExchangesSheet
          data={data}
          prefsApi={prefsApi}
          onClose={() => setSheet(null)}
          notify={(text, kind) => showNotice(text, kind)}
        />
      )}

      {sheet === "headers" && (
        <HeaderColorSheet
          current={headerSettings}
          onClose={() => setSheet(null)}
          notify={ok}
          fail={fail}
        />
      )}

      {sheet === "shell" && (
        <ShellStyleSheet
          current={shellSettings}
          onClose={() => setSheet(null)}
          notify={ok}
          fail={fail}
        />
      )}

      {sheet === "tables" && (
        <TableStyleSheet
          current={tableSettings}
          onClose={() => setSheet(null)}
          notify={ok}
          fail={fail}
        />
      )}

      {sheet === "background" && (
        <BackgroundSheet onClose={() => setSheet(null)} notify={ok} fail={fail} />
      )}

      {sheet === "benchmark" && (
        <BenchmarkSheet onClose={() => setSheet(null)} notify={ok} fail={fail} />
      )}

      {sheet === "newprofile" && (
        <Modal title="New profile" onClose={() => setSheet(null)}>
          <Field label="Profile name">
            <input
              {...FIELDS.createProfile.name}
              aria-label="New profile name"
              placeholder="e.g. Main"
              value={newProfile}
              onChange={(e) => setNewProfile(e.target.value)}
            />
          </Field>
          <Field label="Base currency">
            <select
              aria-label="Base currency"
              value={newBase}
              onChange={(e) => setNewBase(e.target.value)}
            >
              {prefsApi.baseCurrencies.map((ccy) => (
                <option key={ccy} value={ccy}>
                  {ccy}
                </option>
              ))}
            </select>
          </Field>
          <p className="hint">
            Up to 40 characters. No / or \, and no leading or trailing spaces or dots. Spaces inside are fine. New profiles start empty.
          </p>
          <button
            type="button"
            className="ax-btn pri"
            disabled={createMutation.isPending || !newProfile.trim()}
            onClick={() => createMutation.mutate({ name: newProfile.trim(), baseCurrency: newBase })}
          >
            {createMutation.isPending ? "Creating…" : "Create profile"}
          </button>
        </Modal>
      )}

      {target && (
        <Modal title={titleCase(target.name)} onClose={() => setSheet(null)}>
          <div>
            <div className="kv">
              <span>Status</span>
              <b>{target.active ? "Active" : "Inactive"}</b>
            </div>
            <div className="kv">
              <span>Transactions</span>
              <b>{target.trades.toLocaleString("en-US")}</b>
            </div>
            <div className="kv">
              <span>Period</span>
              <b>{target.firstDate ? `${target.firstDate} – ${target.lastDate}` : "—"}</b>
            </div>
          </div>
          {!target.active && (
            <>
              <p className="hint">
                Activating makes every page use this database. Reload any open desktop tab afterward.
              </p>
              <button type="button" className="ax-btn pri" disabled={switchMutation.isPending} onClick={() => switchMutation.mutate(target.name)}>
                {switchMutation.isPending ? "Activating…" : `Activate ${titleCase(target.name)}`}
              </button>
            </>
          )}
          <Field label="Rename">
            <input
              {...FIELDS.renameProfile.to}
              aria-label="New name"
              placeholder={target.name}
              value={renameOf === target.name ? renameTo : ""}
              onChange={(e) => {
                setRenameOf(target.name);
                setRenameTo(e.target.value);
              }}
            />
          </Field>
          <div className="ax-btns">
            <button
              type="button"
              className="ax-btn"
              disabled={renameMutation.isPending || renameOf !== target.name || !renameTo.trim()}
              onClick={() => renameMutation.mutate({ from: target.name, to: renameTo.trim() })}
            >
              Rename
            </button>
            {!target.active && data.profiles.length > 1 && (
              <button type="button" className="ax-btn danger" onClick={() => setDeleteName(target.name)}>
                Delete
              </button>
            )}
          </div>
        </Modal>
      )}

      {deleteName && (
        <ConfirmDialog
          message={`Delete profile "${deleteName}" and all its transactions? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={() => deleteMutation.mutate(deleteName)}
          onCancel={() => setDeleteName(null)}
        />
      )}
    </div>
  );
}


function BenchmarkSheet({
  onClose,
  notify,
  fail,
}: {
  onClose: () => void;
  notify: (text: string) => void;
  fail: (e: unknown) => void;
}) {
  const queryClient = useQueryClient();
  const current = useBenchmarkId();
  const saveMutation = useMutation({
    mutationFn: async (id: BenchmarkId) => await api.saveBenchmark({ id }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["benchmark"] });
      onClose();
      notify("Benchmark saved.");
    },
    onError: fail,
  });
  const pick = (id: BenchmarkId) => {
    if (id === current) {
      onClose();
      return;
    }
    saveMutation.mutate(id);
  };
  return (
    <Modal title="Benchmark" onClose={onClose}>
      <div className="grp" role="listbox" aria-label="Benchmark index">
        {BENCHMARKS.map((b) => (
          <button
            key={b.id}
            type="button"
            className="row"
            role="option"
            aria-selected={current === b.id}
            disabled={saveMutation.isPending}
            onClick={() => pick(b.id)}
          >
            <span style={{ flex: 1 }}>
              <div className="t">{b.name}</div>
              <div className="sub">{b.region}</div>
            </span>
            {current === b.id && (
              <span className="ok">
                <IconCheck />
              </span>
            )}
          </button>
        ))}
        <button
          type="button"
          className="row"
          role="option"
          aria-selected={current === "none"}
          disabled={saveMutation.isPending}
          onClick={() => pick("none")}
        >
          <span style={{ flex: 1 }}>
            <div className="t">None</div>
            <div className="sub">No benchmark line</div>
          </span>
          {current === "none" && (
            <span className="ok">
              <IconCheck />
            </span>
          )}
        </button>
      </div>
    </Modal>
  );
}

function HeaderColorSheet({
  current,
  onClose,
  notify,
  fail,
}: {
  current: HeaderSettings;
  onClose: () => void;
  notify: (text: string) => void;
  fail: (e: unknown) => void;
}) {
  const queryClient = useQueryClient();


  const [draft, setDraft] = useState<string | null>(current.color);
  const [working, setWorking] = useState(current.color ?? "#0b5563");
  const [opacity, setOpacity] = useState(current.opacity);
  const [blur, setBlur] = useState(current.blur);

  const saveMutation = useMutation({
    mutationFn: async (args: { color: string | null; opacity: number; blur: number }) =>
      await api.saveHeaderColors(args),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["headerColors"] });
      notify("Header style saved.");
      onClose();
    },
    onError: fail,
  });

  const pick = (hex: string) => {
    setWorking(hex);
    setDraft(hex);
  };

  const applyDefault = () => {
    setDraft(DEFAULT_HEADER_SETTINGS.color);
    setWorking(DEFAULT_HEADER_SETTINGS.color ?? "#0b5563");
    setOpacity(DEFAULT_HEADER_SETTINGS.opacity);
    setBlur(DEFAULT_HEADER_SETTINGS.blur);
  };

  const atDefault =
    draft === DEFAULT_HEADER_SETTINGS.color &&
    opacity === DEFAULT_HEADER_SETTINGS.opacity &&
    blur === DEFAULT_HEADER_SETTINGS.blur;

  const previewStyle = headerBarStyle({ color: draft, opacity, blur });

  return (
    <Modal title="Header" onClose={onClose}>
      <div
        className={"cp-preview" + (draft ? "" : " grad")}
        style={previewStyle}
        aria-hidden="true"
      >
        <span className="cp-preview-title">Header</span>
        <span className="cp-preview-val">
          {draft ?? "Default gradient"} · {Math.round(opacity)}% · {Math.round(blur)}px
        </span>
      </div>
      <ColorPicker
        value={working}
        onChange={pick}
        opacity={opacity}
        blur={blur}
        onOpacityChange={setOpacity}
        onBlurChange={setBlur}
      />
      <div className="ax-btns">
        <button
          type="button"
          className="ax-btn"
          disabled={atDefault}
          onClick={applyDefault}
        >
          Reset
        </button>
        <button
          type="button"
          className="ax-btn pri"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate({ color: draft, opacity, blur })}
        >
          {saveMutation.isPending ? "Updating…" : "Update"}
        </button>
      </div>
    </Modal>
  );
}


function ShellStyleSheet({
  current,
  onClose,
  notify,
  fail,
}: {
  current: ShellSettings;
  onClose: () => void;
  notify: (text: string) => void;
  fail: (e: unknown) => void;
}) {
  const queryClient = useQueryClient();


  const [draft, setDraft] = useState<string | null>(current.color);
  const [working, setWorking] = useState(current.color ?? "#5b7d8c");
  const [opacity, setOpacity] = useState(current.opacity);
  const [blur, setBlur] = useState(current.blur);

  const saveMutation = useMutation({
    mutationFn: async (args: { color: string | null; opacity: number; blur: number }) =>
      await api.saveShellStyle(args),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["shellStyle"] });
      notify("Navbar style saved.");
      onClose();
    },
    onError: fail,
  });

  const pick = (hex: string) => {
    setWorking(hex);
    setDraft(hex);
  };

  const applyDefault = () => {
    setDraft(DEFAULT_SHELL_SETTINGS.color);
    setWorking(DEFAULT_SHELL_SETTINGS.color ?? "#5b7d8c");
    setOpacity(DEFAULT_SHELL_SETTINGS.opacity);
    setBlur(DEFAULT_SHELL_SETTINGS.blur);
  };

  const atDefault =
    draft === DEFAULT_SHELL_SETTINGS.color &&
    opacity === DEFAULT_SHELL_SETTINGS.opacity &&
    blur === DEFAULT_SHELL_SETTINGS.blur;

  const previewVars = shellVars({ color: draft, opacity, blur });

  return (
    <Modal title="Navbar" onClose={onClose}>
      <div className="shell-preview" aria-hidden="true">
        <div className="shell-preview-pill" style={previewVars}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="shell-preview-dot" />
          ))}
        </div>
        <span className="shell-preview-cap">
          {draft ?? "Default glass"} · {Math.round(opacity)}% · {Math.round(blur)}px
        </span>
      </div>
      <ColorPicker
        value={working}
        onChange={pick}
        opacity={opacity}
        blur={blur}
        onOpacityChange={setOpacity}
        onBlurChange={setBlur}
        adjustLabels={{
          groupLabel: "Navbar opacity and blur",
          opacityLabel: "Navbar opacity",
          blurLabel: "Navbar blur",
        }}
      />
      <div className="ax-btns">
        <button
          type="button"
          className="ax-btn"
          disabled={atDefault}
          onClick={applyDefault}
        >
          Reset
        </button>
        <button
          type="button"
          className="ax-btn pri"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate({ color: draft, opacity, blur })}
        >
          {saveMutation.isPending ? "Updating…" : "Update"}
        </button>
      </div>
    </Modal>
  );
}


function TableStyleSheet({
  current,
  onClose,
  notify,
  fail,
}: {
  current: TableSettings;
  onClose: () => void;
  notify: (text: string) => void;
  fail: (e: unknown) => void;
}) {
  const queryClient = useQueryClient();


  const [draft, setDraft] = useState<string | null>(current.color);
  const [working, setWorking] = useState(current.color ?? "#5b7d8c");
  const [opacity, setOpacity] = useState(current.opacity);
  const [blur, setBlur] = useState(current.blur);

  const saveMutation = useMutation({
    mutationFn: async (args: { color: string | null; opacity: number; blur: number }) =>
      await api.saveTableStyle(args),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["tableStyle"] });
      notify("Panel style saved.");
      onClose();
    },
    onError: fail,
  });

  const pick = (hex: string) => {
    setWorking(hex);
    setDraft(hex);
  };

  const applyDefault = () => {
    setDraft(DEFAULT_TABLE_SETTINGS.color);
    setWorking(DEFAULT_TABLE_SETTINGS.color ?? "#5b7d8c");
    setOpacity(DEFAULT_TABLE_SETTINGS.opacity);
    setBlur(DEFAULT_TABLE_SETTINGS.blur);
  };

  const atDefault =
    draft === DEFAULT_TABLE_SETTINGS.color &&
    opacity === DEFAULT_TABLE_SETTINGS.opacity &&
    blur === DEFAULT_TABLE_SETTINGS.blur;

  const previewVars = tableVars({ color: draft, opacity, blur });

  return (
    <Modal title="Panels" onClose={onClose}>
      <div className="table-preview" aria-hidden="true">
        <div className="table-preview-card" style={previewVars}>
          <div className="table-preview-row head">
            <span>Ticker</span>
            <span>P&amp;L</span>
          </div>
          <div className="table-preview-row">
            <span>BBCA</span>
            <span>+2.4%</span>
          </div>
          <div className="table-preview-row">
            <span>BTCUSDT</span>
            <span>+99.9%</span>
          </div>
        </div>
        <span className="table-preview-cap">
          {draft ?? "Default glass"} · {Math.round(opacity)}% · {Math.round(blur)}px
        </span>
      </div>
      <ColorPicker
        value={working}
        onChange={pick}
        opacity={opacity}
        blur={blur}
        onOpacityChange={setOpacity}
        onBlurChange={setBlur}
        adjustLabels={{
          groupLabel: "Panel opacity and blur",
          opacityLabel: "Panel opacity",
          blurLabel: "Panel blur",
        }}
      />
      <div className="ax-btns">
        <button
          type="button"
          className="ax-btn"
          disabled={atDefault}
          onClick={applyDefault}
        >
          Reset
        </button>
        <button
          type="button"
          className="ax-btn pri"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate({ color: draft, opacity, blur })}
        >
          {saveMutation.isPending ? "Updating…" : "Update"}
        </button>
      </div>
    </Modal>
  );
}


function BackgroundSheet({
  onClose,
  notify,
  fail,
}: {
  onClose: () => void;
  notify: (text: string) => void;
  fail: (e: unknown) => void;
}) {
  const queryClient = useQueryClient();
  const { data } = useBackgroundData();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const choice: BackgroundChoice = data?.choice ?? DEFAULT_BACKGROUND_CHOICE;
  const bgSize: BackgroundSize = data?.backgroundSize ?? DEFAULT_BACKGROUND_SIZE;
  const customUrl: string | null = data?.customUrl ?? null;

  const selectMutation = useMutation({
    mutationFn: async (sel: { choice: BackgroundChoice }) =>
      await api.saveBackground({ choice: sel.choice }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["background"] });
      notify("Background saved.");
      onClose();
    },
    onError: fail,
  });

  const sizeMutation = useMutation({
    mutationFn: async (size: BackgroundSize) => await api.saveBackgroundSize({ size }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["background"] });
      notify("Background size saved.");
    },
    onError: fail,
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {

      const fit = await fitImageForUpload(file);
      const { dataBase64, mimeType } = await fileToBase64(fit.file);
      await api.uploadCustomBackground({ dataBase64, mimeType });
      return fit;
    },
    onSuccess: async (fit) => {
      await queryClient.invalidateQueries({ queryKey: ["background"] });
      notify(
        fit.shrunk
          ? `Custom image saved (resized from ${(fit.fromBytes / 1048576).toFixed(1)} MB).`
          : "Custom image saved.",
      );
    },
    onError: fail,
  });

  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);


  const removeCustomImage = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteCustomBackground({});
      let fresh: BackgroundData | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        fresh = await api.getBackground({});
        if (!fresh.customUrl) break;
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
      if (!fresh || fresh.customUrl) {
        throw new Error("The image is still there after removing it.");
      }
      queryClient.setQueryData(["background"], fresh);
      await queryClient.invalidateQueries({ queryKey: ["background"] });
      notify("Custom image removed.");
    } catch (e) {
      setDeleteError(
        (e instanceof Error ? e.message : String(e)) +
          " The image was not removed — please try again.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const busy =
    selectMutation.isPending ||
    sizeMutation.isPending ||
    uploadMutation.isPending ||
    deleting;

  const pickOption = (id: BackgroundChoice) => {
    if (id === "custom" && !customUrl) {
      fileRef.current?.click();
      return;
    }
    selectMutation.mutate({ choice: id });
  };

  const onFilePicked = (file: File | undefined) => {
    if (file) uploadMutation.mutate(file);
    if (fileRef.current) fileRef.current.value = "";
  };
  const OPTION_LABEL: Record<BackgroundChoice, string> = {
    doodle: "Doodle",
    ashfall: "Ashfall",
    snowfall: "Snowfall",
    custom: "Custom",
  };
  const optionNote = (id: BackgroundChoice): string =>
    id === "doodle"
      ? "Pattern"
      : id === "ashfall" || id === "snowfall"
        ? "Animated"
        : customUrl
          ? "Your image"
          : "Tap to upload";
  const sizeNote =
    choice === "ashfall" || choice === "snowfall"
      ? "Size applies to image backgrounds."
      : BACKGROUND_SIZE_OPTIONS.find((o) => o.id === bgSize)?.note ?? "";

  return (
    <Modal title="Background" onClose={onClose}>
      <div className="bg-grid" role="radiogroup" aria-label="Background">
        {BACKGROUND_OPTIONS.map((o) => {
          const active = choice === o.id;
          const thumb = o.id === "custom" ? (customUrl ?? builtinBackgroundUrl(o.id)) : builtinBackgroundUrl(o.id);
          return (
            <div key={o.id} className="bg-opt-wrap">
              <button
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={o.name}
                className={"bg-opt" + (active ? " on" : "")}
                disabled={busy}
                onClick={() => pickOption(o.id)}
              >
                <span className="bg-thumb">
                  {o.id === "ashfall" ? (
                    <img src={ashfallPreviewUrl} alt="" />
                  ) : o.id === "snowfall" ? (
                    <img src={snowfallPreviewUrl} alt="" />
                  ) : thumb ? (
                    <img src={thumb} alt="" />
                  ) : (
                    <span className="bg-thumb-empty">
                      <IconPlus size={22} />
                    </span>
                  )}
                  {active && (
                    <span className="bg-check">
                      <IconCheck size={12} />
                    </span>
                  )}
                </span>
                <span className="bg-name">{OPTION_LABEL[o.id]}</span>
                <span className="bg-note">{optionNote(o.id)}</span>
              </button>
              {o.id === "custom" && customUrl && (
                <button
                  type="button"
                  className="bg-del-btn"
                  aria-label="Delete custom image"
                  title="Delete custom image"
                  disabled={busy}
                  onClick={() => void removeCustomImage()}
                >
                  <IconTrash size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        aria-label="Upload custom background image"
        style={{ display: "none" }}
        onChange={(e) => onFilePicked(e.target.files?.[0])}
      />
      <div className="bg-upload-row">
        <span className="hint">
          {deleting
            ? "Removing image…"
            : uploadMutation.isPending
              ? "Uploading…"
              : "Your own photo · JPEG, PNG, WebP or GIF · big photos are resized automatically"}
        </span>
        <button
          type="button"
          className="bg-chip-btn"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          {customUrl ? "Replace" : "Upload"}
        </button>
      </div>
      {deleteError && (
        <div className="bg-del-error" role="alert">
          <span className="bg-del-error-text">{deleteError}</span>
          <button
            type="button"
            className="bg-chip-btn"
            disabled={deleting}
            onClick={() => void removeCustomImage()}
          >
            {deleting ? "Retrying…" : "Try again"}
          </button>
        </div>
      )}
      <div className="bg-section-label" id="bg-size-label">
        Background size
      </div>
      <div className="bg-size-list" role="radiogroup" aria-labelledby="bg-size-label">
        {BACKGROUND_SIZE_OPTIONS.map((o) => {
          const active = bgSize === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={o.note}
              className={"bg-size-opt" + (active ? " on" : "")}
              disabled={busy}
              onClick={() => sizeMutation.mutate(o.id)}
            >
              <span className="bg-size-name">{o.name.split(" / ")[0]}</span>
            </button>
          );
        })}
      </div>
      <p className="hint bg-size-hint">{sizeNote}</p>
    </Modal>
  );
}


function FxSheet({
  data,
  prefsApi,
  onClose,
  notify,
  fail,
}: {
  data: StateData;
  prefsApi: DisplayPrefsApi;
  onClose: () => void;
  notify: (text: string) => void;
  fail: (e: unknown) => void;
}) {
  const base = data.baseCurrency;
  const baseRate = data.fxToIDR[base] || 1;
  const [edits, setEdits] = useState<Record<string, string>>({});

  const list = useMemo(() => {
    const s = new Set(prefsApi.shownCurrencies);
    s.add(base);
    return [...s].sort();
  }, [prefsApi.shownCurrencies, base]);

  const fxUpdated = data.fxMeta["updatedAt"]
    ? new Date(data.fxMeta["updatedAt"]).toLocaleString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const valueOf = (ccy: string): string => {
    const edited = edits[ccy];
    if (edited !== undefined) return edited;
    if (ccy === base) return "1";
    const r = data.fxToIDR[ccy];
    return r ? String(r / baseRate) : "";
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const rates: Record<string, number> = {};
      for (const ccy of list) {
        if (ccy === base) continue;
        const v = Number(valueOf(ccy));
        if (!Number.isFinite(v) || v <= 0) throw new Error(`Rate ${ccy} must be > 0.`);
        rates[ccy] = v;
      }
      return await api.saveFxRates({ expectedRevision: data.revision, base, rates });
    },
    onSuccess: () => {
      notify("Rates saved.");
      onClose();
    },
    onError: fail,
  });
  const refreshMutation = useMutation({
    mutationFn: async () => await api.refreshFx({}),
    onSuccess: (res) => {
      notify(`Exchange rates refreshed: ${res.updated} currencies.`);
      onClose();
    },
    onError: fail,
  });

  return (
    <Modal title="Exchange rates" onClose={onClose}>
      <p className="hint">
        Value of 1 unit in {base}. The reporting currency is locked at 1. Currencies come from the Currencies setting.
        {fxUpdated ? ` Last refreshed ${fxUpdated}.` : ""}
      </p>
      <div className="ax-row">
        {list.map((ccy) => (
          <Field key={ccy} label={ccy}>
            <input
              aria-label={`Rate for ${ccy}`}
              inputMode="decimal"
              disabled={ccy === base}
              value={valueOf(ccy)}
              onChange={(e) => setEdits((prev) => ({ ...prev, [ccy]: e.target.value }))}
            />
          </Field>
        ))}
      </div>
      <p className="hint">Rates apply to new trades only. Older trades keep their rate snapshot.</p>
      <div className="ax-btns">
        <button
          type="button"
          className="ax-btn"
          disabled={refreshMutation.isPending || saveMutation.isPending}
          onClick={() => refreshMutation.mutate()}
        >
          {refreshMutation.isPending ? "Refreshing…" : "Refresh rates"}
        </button>
        <button
          type="button"
          className="ax-btn pri"
          disabled={saveMutation.isPending || refreshMutation.isPending}
          onClick={() => saveMutation.mutate()}
        >
          {saveMutation.isPending ? "Saving…" : "Save rates"}
        </button>
      </div>
    </Modal>
  );
}


function CurrenciesSheet({
  prefsApi,
  symbols,
  onClose,
  notify,
}: {
  prefsApi: DisplayPrefsApi;
  symbols: Record<string, string>;
  onClose: () => void;
  notify: (text: string, kind: "error" | "ok" | "info") => void;
}) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(prefsApi.prefs.currencies));
  const [q, setQ] = useState("");

  const needle = q.trim().toLowerCase();
  const vis = prefsApi.baseCurrencies.filter(
    (c) => !needle || `${c} ${symbols[c] || ""}`.toLowerCase().includes(needle),
  );

  const toggle = (v: string) => {
    const next = new Set(sel);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    setSel(next);
  };
  const setAll = (on: boolean) => {
    const next = new Set(sel);
    vis.forEach((c) => (on ? next.add(c) : next.delete(c)));
    setSel(next);
  };

  const save = () => {
    if (!sel.size) {
      notify("Select at least 1 currency.", "error");
      return;
    }
    prefsApi.save({ currencies: [...sel], exchanges: prefsApi.prefs.exchanges });
    notify(`Currencies saved: ${sel.size} currencies`, "ok");
    onClose();
  };
  const reset = () => {
    prefsApi.save({
      currencies: [...DEFAULT_DISPLAY_CURRENCIES],
      exchanges: prefsApi.prefs.exchanges,
    });
    setSel(new Set(DEFAULT_DISPLAY_CURRENCIES));
    notify("Currencies reset to default", "ok");
  };

  return (
    <Modal title="Currencies" onClose={onClose}>
      <div className="dtools">
        <input
          type="search"
          aria-label="Search currencies"
          placeholder="Search currencies…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="button" onClick={() => setAll(true)}>
          All
        </button>
        <button type="button" onClick={() => setAll(false)}>
          None
        </button>
      </div>
      <div className="pl">
        {vis.map((c) => (
          <label key={c} className="ck">
            <input
              type="checkbox"
              checked={sel.has(c)}
              onChange={() => toggle(c)}
            />
            <span>{c}</span>
            <em>{symbols[c] || ""}</em>
          </label>
        ))}
        {vis.length === 0 && <div className="empty">No currencies match.</div>}
      </div>
      <p className="hint">{sel.size} of {prefsApi.baseCurrencies.length} selected</p>
      <div className="ax-btns">
        <button type="button" className="ax-btn" onClick={reset}>
          Reset to default
        </button>
        <button type="button" className="ax-btn pri" onClick={save}>
          Save preferences
        </button>
      </div>
    </Modal>
  );
}


function ExchangesSheet({
  data,
  prefsApi,
  onClose,
  notify,
}: {
  data: StateData;
  prefsApi: DisplayPrefsApi;
  onClose: () => void;
  notify: (text: string, kind: "error" | "ok" | "info") => void;
}) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(prefsApi.prefs.exchanges));
  const [q, setQ] = useState("");

  const exchanges = useMemo(
    () =>
      [...data.refTable].sort(
        (a, b) => a.country.localeCompare(b.country) || a.exchange.localeCompare(b.exchange),
      ),
    [data.refTable],
  );

  const needle = q.trim().toLowerCase();
  const vis = exchanges.filter(
    (r) => !needle || `${r.country} ${r.exchange} ${r.mic}`.toLowerCase().includes(needle),
  );

  const toggle = (v: string) => {
    const next = new Set(sel);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    setSel(next);
  };
  const setAll = (on: boolean) => {
    const next = new Set(sel);
    vis.forEach((r) => (on ? next.add(r.mic) : next.delete(r.mic)));
    setSel(next);
  };

  const save = () => {
    if (!sel.size) {
      notify("Select at least 1 exchange.", "error");
      return;
    }
    prefsApi.save({ currencies: prefsApi.prefs.currencies, exchanges: [...sel] });
    notify(`Exchanges saved: ${sel.size} exchanges`, "ok");
    onClose();
  };
  const reset = () => {
    prefsApi.save({
      currencies: prefsApi.prefs.currencies,
      exchanges: [...DEFAULT_DISPLAY_EXCHANGES],
    });
    setSel(new Set(DEFAULT_DISPLAY_EXCHANGES));
    notify("Exchanges reset to default", "ok");
  };

  return (
    <Modal title="Exchanges" onClose={onClose}>
      <div className="dtools">
        <input
          type="search"
          aria-label="Search exchanges"
          placeholder="Search exchanges…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="button" onClick={() => setAll(true)}>
          All
        </button>
        <button type="button" onClick={() => setAll(false)}>
          None
        </button>
      </div>
      <div className="pl">
        {vis.map((r) => (
          <label key={r.mic} className="ck">
            <input
              type="checkbox"
              checked={sel.has(r.mic)}
              onChange={() => toggle(r.mic)}
            />
            <span>{r.exchange}</span>
            <em>{titleCase(r.country)}</em>
          </label>
        ))}
        {vis.length === 0 && <div className="empty">No exchanges match.</div>}
      </div>
      <p className="hint">{sel.size} of {exchanges.length} selected</p>
      <div className="ax-btns">
        <button type="button" className="ax-btn" onClick={reset}>
          Reset to default
        </button>
        <button type="button" className="ax-btn pri" onClick={save}>
          Save preferences
        </button>
      </div>
    </Modal>
  );
}
