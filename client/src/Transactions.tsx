import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api, type ApiResponse } from "./api";
import type { Actions } from "../../server/src/actions";
import {
currencySymbolFor,
formatMoney,
formatValue,
localDateKey,
sortTradesByDate,
} from "../../server/src/engine";
import { useJournal } from "./journal";
import { useDisplayPrefs } from "./prefs";
import {
fmtQtyInUnit,
isLotUnit,
qtyInUnitValue,
unitWord,
usePurchaseUnit,
type PurchaseUnitSetting,
} from "./purchaseUnit";
import { PageHead, usePanelToggle } from "./PageHead";
import {
ConfirmDialog,
ExchangeSelect,
Field,
IconClose,
IconDownload,
IconPencil,
IconPrint,
IconSearch,
IconMoreVertical,
Modal,
Notice,
inputCls,
inputStyle,
printReport,
} from "./ui";

const FIELDS = actionFields<typeof Actions>();

type StateData = ApiResponse<typeof api, "getState">;
type TradeRow = StateData["trades"][number];

const ACTIONS = [
  "BUY",
  "SELL",
  "DEPOSIT",
  "WITHDRAW",
  "DIVIDEND",
  "FEE",
  "WARRANT",
  "RIGHT",
] as const;

function isCashLike(action: string): boolean {
  return action === "DEPOSIT" || action === "WITHDRAW" || action === "DIVIDEND" || action === "FEE";
}

export function TradeForm({
  editTrade,
  onClose,
}: {
  editTrade?: TradeRow;
  onClose: () => void;
}) {
  const { data, engine } = useJournal();
  const purchaseUnit = usePurchaseUnit();
  const editing = !!editTrade;
  const [date, setDate] = useState(editTrade?.date || localDateKey());
  const [action, setAction] = useState<string>(editTrade?.action || "BUY");
  const [subAction, setSubAction] = useState<string>(editTrade?.subAction || "GRANT");
  const [ticker, setTicker] = useState(editTrade?.ticker || "");
  const [mic, setMic] = useState(editTrade?.mic || "XIDX");
  const [destTicker, setDestTicker] = useState(editTrade?.destTicker || "");


  const editIsCrypto =
    !!editTrade &&
    data?.refTable.find((r) => r.mic === editTrade.mic)?.country === "CRYPTO";
  const [qty, setQty] = useState(() => {
    if (editTrade?.qty == null) return "";
    return editIsCrypto
      ? String(editTrade.qty)
      : String(qtyInUnitValue(editTrade.qty, purchaseUnit) ?? "");
  });

  const qtyNum = Number(qty);
  const isCryptoMic = data?.refTable.find((r) => r.mic === mic)?.country === "CRYPTO";
  const qtyFactor = !isCryptoMic && isLotUnit(purchaseUnit) ? purchaseUnit.lotSize : 1;
  const sharesQty =
    qty.trim() !== "" && Number.isFinite(qtyNum)
      ? Math.round(qtyNum * qtyFactor * 1e6) / 1e6
      : NaN;
  const [price, setPrice] = useState(editTrade?.price != null ? String(editTrade.price) : "");


  const [feePct, setFeePct] = useState<string>(() => {
    if (!editTrade) return "";
    if (engine) return String(engine.feePctFor(editTrade));
    if (typeof editTrade.feePct === "number") return String(editTrade.feePct);
    const dflt = editTrade.action === "BUY" ? data?.buyFeePct : data?.sellFeePct;
    return dflt != null ? String(dflt) : "";
  });
  const [amount, setAmount] = useState(editTrade?.amount != null ? String(editTrade.amount) : "");
  const [currency, setCurrency] = useState(editTrade?.currency || "IDR");
  const [label, setLabel] = useState(editTrade?.label || "");
  const [error, setErrorRaw] = useState("");
  const [done, setDoneRaw] = useState("");
  const [noticeSeq, setNoticeSeq] = useState(0);
  const setError = (v: string) => {
    setErrorRaw(v);
    if (v) setNoticeSeq((s) => s + 1);
  };
  const setDone = (v: string) => {
    setDoneRaw(v);
    if (v) setNoticeSeq((s) => s + 1);
  };


  const prefs = useDisplayPrefs(data?.refTable || []);
  const currencies = useMemo(() => {
    const shown = new Set(prefs.shownCurrencies);
    if (currency) shown.add(currency);
    return prefs.baseCurrencies.filter((c) => shown.has(c));
  }, [prefs, currency]);
  const shownRefTable = useMemo(() => {
    const rows = prefs.shownExchanges;
    if (mic && !rows.some((r) => r.mic === mic)) {
      const cur = (data?.refTable || []).find((r) => r.mic === mic);
      return cur ? [...rows, cur] : rows;
    }
    return rows;
  }, [prefs, mic, data]);

  const quoteCcy =
    engine && ticker && mic ? engine.quoteCurrency(ticker.toUpperCase(), mic) : "";

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error("Journal not loaded.");
      const base = {
        expectedRevision: data.revision,
        date,
        label: label.trim() || undefined,
      };
      if (action === "BUY" || action === "SELL") {
        return await api.addTrade({
          ...base,
          action,
          ticker: ticker.trim().toUpperCase(),
          mic,
          qty: sharesQty,
          price: Number(price),
        });
      }
      if (action === "WARRANT" || action === "RIGHT") {
        if (subAction === "EXERCISE") {
          return await api.addTrade({
            ...base,
            action,
            subAction: "EXERCISE",
            ticker: ticker.trim().toUpperCase(),
            destTicker: destTicker.trim().toUpperCase(),
            mic,
            qty: sharesQty,
            price: Number(price),
          });
        }
        return await api.addTrade({
          ...base,
          action,
          subAction: subAction === "EXPIRED" ? "EXPIRED" : "GRANT",
          ticker: ticker.trim().toUpperCase(),
          mic,
          qty: sharesQty,
        });
      }
      return await api.addTrade({
        ...base,
        action: action as "DEPOSIT" | "WITHDRAW" | "DIVIDEND" | "FEE",
        currency,
        amount: Number(amount),
        ticker:
          action === "DIVIDEND" && ticker.trim()
            ? ticker.trim().toUpperCase()
            : undefined,
      });
    },
    onSuccess: (res) => {
      setError("");
      setDone(res.message);
      setTimeout(onClose, 900);
    },
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!data || !editTrade) throw new Error("Journal not loaded.");
      return await api.updateTrade({
        expectedRevision: data.revision,
        id: editTrade.id,
        date,
        label: label.trim() || undefined,
        ticker: ticker.trim() ? ticker.trim().toUpperCase() : undefined,
        mic: mic || undefined,
        destTicker: destTicker.trim() ? destTicker.trim().toUpperCase() : undefined,
        subAction:
          subAction === "GRANT" || subAction === "EXERCISE" || subAction === "EXPIRED"
            ? subAction
            : undefined,
        qty: qty !== "" ? sharesQty : undefined,
        price: price !== "" ? Number(price) : undefined,
        feePct:
          (action === "BUY" || action === "SELL") && feePct !== ""
            ? Number(feePct)
            : undefined,
        amount: amount !== "" ? Number(amount) : undefined,
        currency: currency || undefined,
      });
    },
    onSuccess: () => {
      setError("");
      setDone(`${editTrade?.id} updated.`);
      setTimeout(onClose, 900);
    },
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
  });


  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!data || !editTrade) throw new Error("Journal not loaded.");
      return await api.deleteTrade({
        expectedRevision: data.revision,
        id: editTrade.id,
      });
    },
    onSuccess: (res) => {
      setConfirmDelete(false);
      setError("");
      setDone(`Deleted ${res.deleted.join(" + ")}.`);
      setTimeout(onClose, 900);
    },
    onError: (e) => {
      setConfirmDelete(false);
      setError(e instanceof Error ? e.message : String(e));
    },
  });

  const busy = addMutation.isPending || editMutation.isPending || deleteMutation.isPending;


  const feePreview = useMemo(() => {
    if (!editing || (action !== "BUY" && action !== "SELL")) return null;
    const q = sharesQty;
    const p = Number(price);
    const f = Number(feePct);
    if (feePct === "" || !Number.isFinite(q) || !Number.isFinite(p) || !Number.isFinite(f)) {
      return null;
    }
    const gross = q * p;
    const fee = (gross * f) / 100;
    return { fee, net: action === "BUY" ? gross + fee : gross - fee };
  }, [editing, action, sharesQty, price, feePct]);

  const derivative = action === "WARRANT" || action === "RIGHT";
  const showStock = action === "BUY" || action === "SELL" || (derivative && subAction !== "EXERCISE");
  const showExercise = derivative && subAction === "EXERCISE";
  const showCash = isCashLike(action);

  const submit = () => {
    setError("");
    if (!date) {
      setError("Select a date.");
      return;
    }
    if (showStock || showExercise) {


      if (qty.trim() === "" || !Number.isFinite(qtyNum) || qtyNum <= 0) {
        setError("Enter a quantity in shares (decimals allowed).");
        return;
      }
    }
    if (editing && (action === "BUY" || action === "SELL")) {
      const f = Number(feePct);
      if (feePct.trim() === "" || !Number.isFinite(f) || f < 0 || f > 100) {
        setError("Enter a valid broker fee % (0–100).");
        return;
      }
    }
    if (editing) editMutation.mutate();
    else addMutation.mutate();
  };

  return (
    <>
    <Modal title={editing ? `Edit ${editTrade?.id}` : "New Transaction"} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input
              type="date"
              aria-label="Date"
              className={inputCls}
              style={inputStyle}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Activity">
            <select
              aria-label="Activity"
              className={inputCls}
              style={inputStyle}
              value={action}
              disabled={editing}
              onChange={(e) => setAction(e.target.value)}
            >
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {derivative && (
          <Field label="Type">
            <select
              aria-label="Derivative type"
              className={inputCls}
              style={inputStyle}
              value={subAction}
              onChange={(e) => setSubAction(e.target.value)}
            >
              <option value="GRANT">Free grant</option>
              <option value="EXERCISE">Exercise (redeem into shares)</option>
              <option value="EXPIRED">Expired (warrant worthless)</option>
            </select>
          </Field>
        )}

        {showStock && (
          <>
            <Field label="Ticker">
              <input
                {...FIELDS.addTrade.ticker}
                aria-label="Ticker"
                className={inputCls}
                style={inputStyle}
                value={ticker}
                placeholder={derivative ? "e.g. BBCA-W" : "e.g. BBCA"}
                onChange={(e) => setTicker(e.target.value)}
              />
            </Field>
            <Field label="Exchange">
              <ExchangeSelect
                refTable={shownRefTable}
                value={mic}
                onChange={setMic}
                ariaLabel="Exchange"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={isCryptoMic ? "Quantity" : `Quantity (${unitWord(purchaseUnit)})`}>
                <input
                  {...FIELDS.addTrade.qty}
                  aria-label={isCryptoMic ? "Quantity" : `Quantity in ${unitWord(purchaseUnit)}`}
                  className={inputCls}
                  style={inputStyle}
                  inputMode="decimal"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              </Field>
              {(action === "BUY" || action === "SELL") && (
                <Field label={quoteCcy ? `Price (${quoteCcy})` : "Price"}>
                  <input
                    {...FIELDS.addTrade.price}
                    aria-label="Price"
                    className={inputCls}
                    style={inputStyle}
                    inputMode="decimal"
                    value={price}
                    placeholder="0 = grant"
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </Field>
              )}
            </div>
            {editing && (action === "BUY" || action === "SELL") && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Broker Fee (%)">
                    <input
                      {...FIELDS.updateTrade.feePct}
                      aria-label="Broker fee percent"
                      className={inputCls}
                      style={inputStyle}
                      inputMode="decimal"
                      value={feePct}
                      onChange={(e) => setFeePct(e.target.value)}
                    />
                  </Field>
                  <Field label="Fee amount">
                    <input
                      aria-label="Fee amount"
                      className={inputCls}
                      style={inputStyle}
                      value={feePreview ? formatMoney(feePreview.fee, "") : ""}
                      readOnly
                    />
                  </Field>
                </div>
                {feePreview && (
                  <p className="text-xs" style={{ color: "var(--dim)" }}>
                    Net amount after fee: {withSym(symFor(data?.refTable, quoteCcy), formatMoney(feePreview.net, ""))}
                  </p>
                )}
              </>
            )}
            {derivative && subAction === "GRANT" && (
              <p className="text-xs" style={{ color: "var(--dim)" }}>
                A grant creates a free derivative: price 0, fee 0.
              </p>
            )}
            {derivative && subAction === "EXPIRED" && (
              <p className="text-xs" style={{ color: "var(--dim)" }}>
                Expired writes the held quantity off at its average cost.
              </p>
            )}
          </>
        )}

        {showExercise && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Source ticker">
                <input
                  {...FIELDS.addTrade.ticker}
                  aria-label="Source ticker"
                  className={inputCls}
                  style={inputStyle}
                  value={ticker}
                  placeholder="e.g. BBCA-W"
                  onChange={(e) => setTicker(e.target.value)}
                />
              </Field>
              <Field label="Destination ticker">
                <input
                  {...FIELDS.addTrade.destTicker}
                  aria-label="Destination ticker"
                  className={inputCls}
                  style={inputStyle}
                  value={destTicker}
                  placeholder="e.g. BBCA"
                  onChange={(e) => setDestTicker(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Exchange">
              <ExchangeSelect
                refTable={shownRefTable}
                value={mic}
                onChange={setMic}
                ariaLabel="Exchange"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={isCryptoMic ? "Quantity" : `Quantity (${unitWord(purchaseUnit)})`}>
                <input
                  {...FIELDS.addTrade.qty}
                  aria-label={isCryptoMic ? "Quantity" : `Quantity in ${unitWord(purchaseUnit)}`}
                  className={inputCls}
                  style={inputStyle}
                  inputMode="decimal"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              </Field>
              <Field label="Exercise price">
                <input
                  {...FIELDS.addTrade.price}
                  aria-label="Exercise price"
                  className={inputCls}
                  style={inputStyle}
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </Field>
            </div>
          </>
        )}

        {showCash && (
          <>
            {action === "DIVIDEND" && (
              <Field label="Ticker (optional)">
                <input
                  {...FIELDS.addTrade.ticker}
                  aria-label="Dividend ticker"
                  className={inputCls}
                  style={inputStyle}
                  value={ticker}
                  placeholder="e.g. BBCA"
                  onChange={(e) => setTicker(e.target.value)}
                />
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Currency">
                <select
                  aria-label="Currency"
                  className={inputCls}
                  style={inputStyle}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Amount">
                <input
                  {...FIELDS.addTrade.amount}
                  aria-label="Amount"
                  className={inputCls}
                  style={inputStyle}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </Field>
            </div>
          </>
        )}

        <Field label="Label (optional)">
          <input
            {...FIELDS.addTrade.label}
            aria-label="Label"
            className={inputCls}
            style={inputStyle}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </Field>

        {error && <Notice key={`e${noticeSeq}`} text={error} kind="error" />}
        {done && <Notice key={`d${noticeSeq}`} text={done} kind="ok" />}
        {editing ? (
          <div className="ax-btns">
            <button
              type="button"
              className="ax-btn danger"
              disabled={busy || !!editTrade?.consolidatedInto}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </button>
            <button
              type="button"
              className="ax-btn pri"
              disabled={busy}
              onClick={submit}
            >
              {editMutation.isPending ? "Updating…" : "Update"}
            </button>
            <button
              type="button"
              className="ax-btn"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="ax-btn pri tall"
            disabled={busy}
            onClick={submit}
          >
            {busy ? "Adding…" : "Add transaction"}
          </button>
        )}
      </div>
    </Modal>
    {confirmDelete && editTrade && (
      <ConfirmDialog
        message={`Delete ${editTrade.id}? A linked exercise partner is removed together with it.`}
        confirmLabel="Delete"
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    )}
    </>
  );
}

export function tradeBadges(t: TradeRow, data: StateData): string[] {
  const badges: string[] = [];
  if (t.isSplit) badges.push("SPLIT");
  if (t.action === "BUY" && t.linkedExerciseId) {
    const wo = data.trades.find((x) => x.id === t.linkedExerciseId);
    if (wo && (wo.action === "WARRANT" || wo.action === "RIGHT")) badges.push("EXERCISE");
  }
  if ((t.action === "WARRANT" || t.action === "RIGHT") && t.subAction) badges.push(t.subAction);
  if (t.noCash) badges.push("NO CASH");
  return badges;
}


export function tradeFigures(
  t: TradeRow,
  feePctFor: (t: TradeRow) => number,
): { priced: boolean; gross: number; feePct: number; fee: number; net: number } {
  const priced = t.action === "BUY" || t.action === "SELL";
  const gross = priced ? (t.qty ?? 0) * (t.price ?? 0) : (t.amount ?? 0);
  const feePct = priced ? feePctFor(t) : 0;
  const fee = priced ? (gross * feePct) / 100 : 0;
  const net = t.action === "BUY" ? gross + fee : t.action === "SELL" ? gross - fee : gross;
  return { priced, gross, feePct, fee, net };
}


const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtDay(d: string): string {
  const [y, m, day] = d.split("-");
  return `${day} ${MON[Number(m) - 1] ?? m} ${y}`;
}
function fmtMonth(d: string): string {
  const [y, m] = d.split("-");
  return `${MON[Number(m) - 1] ?? m} ${y}`;
}

function fmtAmt(v: number): string {
  return formatValue(Math.abs(v));
}

// Amounts show the currency symbol (Rp, $, ...); the code itself stays
// in labels, selectors and exports.
function symFor(refTable: StateData["refTable"] | undefined, ccy: string): string {
  return currencySymbolFor(ccy, refTable?.find((r) => r.currency === ccy)?.currency_symbol);
}

function withSym(sym: string, body: string): string {
  return sym ? `${sym} ${body}` : body;
}

function signedAmount(
  t: TradeRow,
  sym: string,
  setting: PurchaseUnitSetting,
  feePctFor: (t: TradeRow) => number,
): { text: string; pos: boolean } {
  const n = (v: number) => withSym(sym, fmtAmt(v));
  const f = tradeFigures(t, feePctFor);
  if (t.action === "BUY") return { text: `\u2212${n(f.net)}`, pos: false };
  if (t.action === "SELL") return { text: `+${n(f.net)}`, pos: true };
  if (t.action === "DEPOSIT" || t.action === "DIVIDEND") return { text: `+${n(t.amount ?? 0)}`, pos: true };
  if (t.action === "WITHDRAW" || t.action === "FEE") return { text: `\u2212${n(t.amount ?? 0)}`, pos: false };
  return { text: `${fmtQtyInUnit(t.qty, setting)} ${unitWord(setting)}`, pos: false };
}

// Total of the currently displayed (filtered + searched) rows, using the
// same signed amounts the rows show. Money is totalled per currency, never
// summed across currencies; warrant/right rows show quantity, so their
// total is a quantity too.
function filteredTotalText(
  rows: TradeRow[],
  filter: string,
  data: StateData,
  setting: PurchaseUnitSetting,
  feePctFor: (t: TradeRow) => number,
): string | null {
  if (filter === "ALL") return null;
  if (filter === "WARRANT" || filter === "RIGHT") {
    const qty = rows.reduce((sum, t) => sum + (t.qty ?? 0), 0);
    return `${fmtQtyInUnit(qty, setting)} ${unitWord(setting)}`;
  }
  if (rows.length === 0) return "0 amount";
  const byCurrency = new Map<string, number>();
  for (const t of rows) {
    const ccy = t.currency || data.refTable.find((r) => r.mic === t.mic)?.currency || "";
    const f = tradeFigures(t, feePctFor);
    const signed =
      t.action === "BUY"
        ? -f.net
        : t.action === "SELL"
          ? f.net
          : t.action === "WITHDRAW" || t.action === "FEE"
            ? -(t.amount ?? 0)
            : (t.amount ?? 0);
    byCurrency.set(ccy, (byCurrency.get(ccy) ?? 0) + signed);
  }
  return [...byCurrency.entries()]
    .map(([ccy, total]) => `${total < 0 ? "\u2212" : "+"}${withSym(symFor(data.refTable, ccy), fmtAmt(total))}`)
    .join(" \u2022 ");
}

export function TransactionsView({ focus = "" }: { focus?: string }) {
  const { data, engine } = useJournal();
  const [toolsOpen, toggleTools] = usePanelToggle("history");
  const purchaseUnit = usePurchaseUnit();
  const feePctFor = (t: TradeRow): number =>
    engine ? engine.feePctFor(t) : (t.feePct ?? 0);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState(focus);
  const [open, setOpen] = useState<string | null>(null);
  const [toolsMenu, setToolsMenu] = useState<{ x: number; y: number } | null>(null);


  const [editTrade, setEditTrade] = useState<TradeRow | null>(null);

  const rows = useMemo(() => {
    if (!data) return [];


    let list = data.trades.filter((t) => !(t.mergedFrom && t.mergedFrom.length > 0));
    if (filter !== "ALL") list = list.filter((t) => t.action === filter);
    const q = search.trim().toUpperCase();
    if (q) {
      list = list.filter(
        (t) =>
          (t.ticker || "").includes(q) ||
          t.id.toUpperCase().includes(q) ||
          (t.label || "").toUpperCase().includes(q),
      );
    }
    return sortTradesByDate([...list], true);
  }, [data, filter, search]);

  if (!data) return null;

  const totalText = filteredTotalText(rows as TradeRow[], filter, data, purchaseUnit, feePctFor);

  const filterDefs: [string, string][] = [
    ["ALL", "All"],
    ["BUY", "Buy"],
    ["SELL", "Sell"],
    ["DIVIDEND", "Dividend"],
    ["DEPOSIT", "Deposit"],
    ["WITHDRAW", "Withdraw"],
    ["FEE", "Fee"],
    ["WARRANT", "Warrant"],
    ["RIGHT", "Right"],
  ];

  const printTransactions = () => {
    printReport({
      fileName: "transactions.html",
      title: "Transactions",
      meta: filter === "ALL" ? "All activities" : filter,
      head: ["ID", "Date", "Action", "Ticker", "Exchange", `Qty (${unitWord(purchaseUnit)})`, "Price", "Gross Amount", "Fee", "Net Amount", "Currency", "Label"],
      rightCols: [5, 6, 7, 8, 9],
      rows: rows.map((t) => {
        const f = tradeFigures(t as TradeRow, feePctFor);
        const hasAmount = f.priced || t.amount != null;
        return [
          t.id,
          t.date,
          t.action,
          t.ticker || "",
          t.mic || "",
          t.qty != null ? fmtQtyInUnit(t.qty, purchaseUnit) : "",
          t.price != null ? formatMoney(t.price, "") : "",
          hasAmount ? formatMoney(f.gross, "") : "",
          f.priced ? formatMoney(f.fee, "") : "",
          hasAmount ? formatMoney(f.net, "") : "",
          t.currency || "",
          t.label || "",
        ];
      }),
    });
  };

  const exportCsv = () => {
    const head = ["ID", "Date", "Action", "Ticker", "Exchange", `Qty (${unitWord(purchaseUnit)})`, "Price", "Gross Amount", "Fee %", "Fee", "Net Amount", "Currency", "Label"];
    const lines = rows.map((t) => {
      const f = tradeFigures(t as TradeRow, feePctFor);
      const hasAmount = f.priced || t.amount != null;
      return [
        t.id,
        t.date,
        t.action,
        t.ticker || "",
        t.mic || "",
        qtyInUnitValue(t.qty, purchaseUnit) ?? "",
        t.price ?? "",
        hasAmount ? f.gross : "",
        f.priced ? f.feePct : "",
        f.priced ? f.fee : "",
        hasAmount ? f.net : "",
        t.currency || "",
        `"${(t.label || "").replace(/"/g, '""')}"`,
      ].join(",");
    });
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "transactions.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  let lastMonth = "";
  return (
    <div className="pf">
      {}
      <div className="pf-top">
        <PageHead
          title="Transactions"
          panelId="history-tools"
          open={toolsOpen}
          onToggle={() => {
            setToolsMenu(null);
            toggleTools();
          }}
        >
        <>
        <div className="pf-tools">
          <label className="sbox pf-search">
            <IconSearch />
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search ticker / label / ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button type="button" className="sclear" aria-label="Clear search" onClick={() => setSearch("")}>
                <IconClose />
              </button>
            )}
          </label>
          <button
            type="button"
            className="pf-filter-btn"
            aria-label="Filter, download or print transactions"
            aria-haspopup="menu"
            aria-expanded={toolsMenu !== null}
            onClick={(e) => {
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setToolsMenu(toolsMenu ? null : { x: Math.max(12, Math.min(r.right - 220, window.innerWidth - 232)), y: r.bottom + 6 });
            }}
          >
            <IconMoreVertical />
          </button>
        </div>
        {}
        <div className="pf-countbar tnum">
          {rows.length} transactions{totalText ? ` \u2022 ${totalText}` : ""}
        </div>
        </>
        </PageHead>
      </div>
      {toolsMenu && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 70 }} onClick={() => setToolsMenu(null)} />
          <div className="smenu" role="menu" style={{ left: toolsMenu.x, top: toolsMenu.y }}>
            {filterDefs.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="menuitemradio"
                aria-checked={filter === k}
                className={filter === k ? "on" : ""}
                onClick={() => {
                  setFilter(k);
                  setToolsMenu(null);
                }}
              >
                <span className="mk">{filter === k ? "✓" : ""}</span>
                {label}
              </button>
            ))}
            <div className="sep" role="separator" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setToolsMenu(null);
                exportCsv();
              }}
            >
              <IconDownload /> Download CSV
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setToolsMenu(null);
                printTransactions();
              }}
            >
              <IconPrint /> Print
            </button>
          </div>
        </>
      )}
      <div className="stack">
        {rows.length === 0 ? (
          <div className="empty">No transactions match.</div>
        ) : (
          <section className="grp tbl-surface" style={{ padding: "2px 16px 6px" }}>
          {rows.map((t) => {
            const month = fmtMonth(t.date);
            const head = month !== lastMonth;
            lastMonth = month;
            const badges = tradeBadges(t as TradeRow, data);
            const ccy = t.currency || data.refTable.find((r) => r.mic === t.mic)?.currency || "";
            const sym = symFor(data.refTable, ccy);
            const amt = signedAmount(t as TradeRow, sym, purchaseUnit, feePctFor);
            const isTrade = t.action === "BUY" || t.action === "SELL";
            const f = tradeFigures(t as TradeRow, feePctFor);
            const isExercise =
              (t.action === "WARRANT" || t.action === "RIGHT") && t.subAction === "EXERCISE";
            const sub = [
              fmtDay(t.date),
              isTrade ? `${fmtQtyInUnit(t.qty, purchaseUnit)} ${unitWord(purchaseUnit)} @ ${withSym(sym, formatMoney(t.price, ""))}` : t.label || "",
            ]
              .filter(Boolean)
              .join(" · ");
            const title = t.ticker || t.currency || t.label || t.action;
            return (
              <div key={t.id}>
                {head && <div className="hgroup">{month}</div>}
                <div className="hi">
                  <button
                    type="button"
                    className="hi-row"
                    aria-expanded={open === t.id}
                    onClick={() => setOpen(open === t.id ? null : t.id)}
                  >
                    <span className="hi-main">
                      <span className="hi-t">
                        {title}
                        <span className={"badge " + (t.action === "BUY" ? "buy" : t.action === "SELL" ? "sell" : "")}>
                          {t.action}
                        </span>
                      </span>
                      <span className="hi-s">{sub}</span>
                    </span>
                    <span className={"hi-amt tnum" + (amt.pos ? " pos" : "")}>{amt.text}</span>
                  </button>
                  {open === t.id && (
                    <div className="hi-detail">
                      <button
                        type="button"
                        className="hi-edit-btn"
                        aria-label={`Edit ${t.id}`}
                        disabled={!!t.consolidatedInto}
                        onClick={() => setEditTrade(t as TradeRow)}
                      >
                        <IconPencil size={17} />
                      </button>
                      <div className="dgrid">
                        <div>
                          <div className="k">ID</div>
                          <div className="v">{t.id}</div>
                        </div>
                        <div>
                          <div className="k">Exchange</div>
                          <div className="v">{t.mic || "—"}</div>
                        </div>
                        {isTrade && (
                          <>
                            <div>
                              <div className="k">Quantity ({unitWord(purchaseUnit)})</div>
                              <div className="v tnum">{fmtQtyInUnit(t.qty, purchaseUnit)}</div>
                            </div>
                            <div>
                              <div className="k">Price</div>
                              <div className="v tnum">{formatMoney(t.price, "")}</div>
                            </div>
                            <div>
                              <div className="k">Gross Amount</div>
                              <div className="v tnum">{formatMoney(f.gross, "")}</div>
                            </div>
                            <div>
                              <div className="k">Fee ({formatValue(f.feePct)}%)</div>
                              <div className="v tnum">{formatMoney(f.fee, "")}</div>
                            </div>
                            <div>
                              <div className="k">Net Amount</div>
                              <div className="v tnum">{formatMoney(f.net, "")}</div>
                            </div>
                            <div>
                              <div className="k">Currency</div>
                              <div className="v">{ccy || "—"}</div>
                            </div>
                          </>
                        )}
                        {isExercise && (
                          <div>
                            <div className="k">Amount</div>
                            <div className="v tnum">{formatMoney((t.qty ?? 0) * (t.price ?? 0), "")}</div>
                          </div>
                        )}
                        {!isTrade && !isExercise && t.amount != null && (
                          <div>
                            <div className="k">Amount</div>
                            <div className="v tnum">
                              {withSym(symFor(data.refTable, t.currency || ""), formatMoney(t.amount, ""))}
                            </div>
                          </div>
                        )}
                        {t.label && (
                          <div className="full">
                            <div className="k">Label</div>
                            <div className="v">{t.label}</div>
                          </div>
                        )}
                        {badges.length > 0 && (
                          <div className="full">
                            <div className="k">Flags</div>
                            <div className="v">{badges.join(" · ")}</div>
                          </div>
                        )}
                      </div>
                      {!!t.consolidatedInto && (
                        <p className="text-xs" style={{ color: "var(--dim)", marginTop: 8 }}>
                          Replaced by a split — undo the split before editing or deleting this trade.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          </section>
        )}
      </div>
      {editTrade && (
        <TradeForm editTrade={editTrade} onClose={() => setEditTrade(null)} />
      )}
    </div>
  );
}
