export interface Trade {
  id: string;
  seq: number;
  date: string;
  action: string;
  ticker?: string;
  mic?: string;
  subAction?: string;
  destTicker?: string;
  qty?: number;
  price?: number;
  feePct?: number;
  currency?: string;
  amount?: number;
  fxToIDR?: number;
  label?: string;
  linkedExerciseId?: string;
  consolidatedInto?: string;
  mergedFrom?: string[];
  isSplit?: boolean;
  splitFrom?: string;
  splitRatio?: string;
  splitDate?: string;
  splitRole?: string;
  noCash?: boolean;
}

export interface PriceEntry {
  price?: number;
  prevClose?: number | null;
  currency?: string;
  companyName?: string;
  priceDate?: string;
  timestamp?: string;
  source?: string;
  tvSymbol?: string;
}

export interface RefRow {
  country: string;
  country_code: string;
  exchange: string;
  mic: string;
  suffix_yahoo: string;
  prefix_tradingview: string;
  currency: string;
  currency_symbol: string;
}

// Display symbols only: amounts are shown with the currency's symbol
// (IDR -> "Rp", USD -> "$"), while codes stay in use internally for FX,
// base currency and quote currency. A symbol stored in the reference
// table wins over this fallback mapping.
export const CURRENCY_SYMBOLS: Record<string, string> = {
  IDR: "Rp", USD: "$", EUR: "€", GBP: "£", JPY: "¥", CNY: "CN¥",
  HKD: "HK$", AUD: "A$", CAD: "C$", NZD: "NZ$", SGD: "S$", MYR: "RM",
  THB: "฿", PHP: "₱", VND: "₫", KRW: "₩", TWD: "NT$", INR: "₹",
  PKR: "Rs", BDT: "৳", LKR: "Rs", NGN: "₦", ZAR: "R", EGP: "E£",
  SAR: "﷼", KWD: "د.ك", ILS: "₪", TRY: "₺", RUB: "₽", PLN: "zł",
  RON: "lei", BGN: "лв", DKK: "kr", NOK: "kr", SEK: "kr", CHF: "Fr.",
  BRL: "R$", MXN: "Mex$", CLP: "CL$", ARS: "AR$", COP: "CO$",
  PEN: "S/", AED: "د.إ", QAR: "ر.ق", USDT: "₮", USDC: "$", DAI: "◈",
};

export function currencySymbolFor(code: string, preferred?: string | null): string {
  const ccy = (code || "").trim().toUpperCase();
  if (!ccy) return "";
  if (ccy === "IDR") return "Rp";
  const stored = (preferred || "").trim();
  if (stored && stored.toUpperCase() !== ccy) return stored;
  return CURRENCY_SYMBOLS[ccy] || ccy;
}

export interface EngineState {
  trades: Trade[];
  prices: Record<string, PriceEntry>;
  fxToIDR: Record<string, number>;
  baseCurrency: string;
  buyFeePct: number;
  sellFeePct: number;
  positionStatus: Record<string, string>;
  refTable: RefRow[];
}

interface Position {
  ticker: string;
  mic: string;
  currency: string;
  qty: number;
  shortQty: number;
  shortProceeds: number;
  shortProceedsBase: number;
  totalBuyCost: number;
  totalBuyCostBase: number;
  avgBuyPrice: number;
  avgBuyPriceBase: number;
  realizedPnl: number;
  realizedPnlBase: number;
  realizedTrading: number;
  realizedTradingBase: number;
  realizedFromDividends: number;
  realizedFromDividendsBase: number;
  realizedTradingOnly: number;
  realizedTradingOnlyBase: number;
  oversold: boolean;
  oversoldQty: number;
  oversoldFeeLoss: number;
  oversoldFeeLossBase: number;
  totalBuyGross: number;
  totalBuyGrossBase: number;
  totalSellGross: number;
  totalSellGrossBase: number;
  exerciseCostOut: number;
  exerciseCostOutBase: number;
  reconciledCostBasis: number;
  reconciledCostBasisBase: number;
  costBasisDiff: number;
  costBasisDiffBase: number;
  status: string | null;
  writeOff: number;
  writeOffBase: number;
  writeOffQty: number;
}

export const QTY_EPS = 1e-7;
export const CASH_EPS = 0.01;
export const STABLECOINS = ["USDT", "USDC", "DAI"];

export function cashGuardWorse(baselineLow: number, candidateLow: number): boolean {
  return candidateLow < -CASH_EPS && candidateLow < baselineLow - CASH_EPS;
}

export function pad5(n: number): string {
  return String(n).padStart(5, "0");
}

function tradeDateValue(value: string | undefined | null): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const text = String(value).trim();

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));


  const parts = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (parts) {
    const first = Number(parts[1]);
    const second = Number(parts[2]);
    const month = (first > 12 ? second : first) - 1;
    const day = first > 12 ? first : second;
    const year = Number(parts[3]);
    return Date.UTC(year, month, day);
  }
  const namedParts = text.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/i);
  if (namedParts) {
    const months: Record<string, number> = {
      jan: 0, january: 0,
      feb: 1, february: 1,
      mar: 2, march: 2,
      apr: 3, april: 3,
      may: 4,
      jun: 5, june: 5,
      jul: 6, july: 6,
      aug: 7, august: 7,
      sep: 8, september: 8,
      oct: 9, october: 9,
      nov: 10, november: 10,
      dec: 11, december: 11,
    };
    const month = months[(namedParts[2] ?? "").toLowerCase()];
    if (month !== undefined) {
      return Date.UTC(Number(namedParts[3]), month, Number(namedParts[1]));
    }
  }
  const parsed = Date.parse(text);
  if (Number.isFinite(parsed)) return parsed;
  return Number.POSITIVE_INFINITY;
}

function balancePriority(action: string): number {
  if (action === "DEPOSIT") return 0;
  if (action === "IPO" || action === "BUY" || action === "GRANT" || action === "EXERCISE") return 1;
  if (action === "SELL" || action === "EXPIRED") return 2;
  return 3;
}

function compareBalanceOrder(a: Trade, b: Trade): number {
  const dateDiff = tradeDateValue(a.date) - tradeDateValue(b.date);
  if (dateDiff !== 0) return dateDiff;
  return (a.seq || 0) - (b.seq || 0);
}


export const APP_TIME_ZONE = "Asia/Jakarta";

export function localDateKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: APP_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {

  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isDerivativeTicker(ticker: string | undefined | null): boolean {
  if (!ticker) return false;
  const u = String(ticker).toUpperCase();
  return u.endsWith("-W") || u.endsWith("-R");
}

function isCashAction(a: string): boolean {
  return a === "DEPOSIT" || a === "WITHDRAW";
}

function isXirrEligible(action: string): boolean {
  return action === "DEPOSIT" || action === "WITHDRAW";
}

function validPositionStatus(s: string | undefined | null): string | null {
  return s === "SUSPENDED" || s === "DELISTED" ? s : null;
}

export interface SnapshotRow {
  ticker: string;
  mic: string;
  name: string;
  qty: number;
  crypto: boolean;
  avg: number;
  cost: number;
  value: number | null;
  price: number | null;
  priceBase: number | null;
  ccy: string;
  deriv: boolean;
  status: string | null;
  oversold: boolean;
}

export interface Snapshot {
  base: string;
  sym: string;
  baseRate: number;
  rows: SnapshotRow[];
  positions: Position[];
  mv: number;
  cost: number;
  missing: number;
  todayPnl: number;
  todayPnlCount: number;
  todayPnlMissing: number;
  cash: number;
  cashIDR: number;
  netContrib: number;
  grossDeposits: number;
  grossWithdrawals: number;
  totalPnl: number;
  returnOnDeposits: number | null;
  income: number;
  fees: number;
  realized: number;
  irr: number | null;
  irrNote: string;
  cashLow: number;
  cashLowDate: string | null;
  lastTs: string;
  nTrades: number;
  firstDate: string;
  overviewTotal: number;
  overviewProfit: number;
  overviewLoss: number;
  allocStocks: number;
  allocCrypto: number;
  allocCash: number;
  allocOther: number;
}

export function createEngine(state: EngineState) {
  const trades = state.trades;
  const prices = state.prices;


  const fxToIDR: Record<string, number> = { ...state.fxToIDR };
  if (fxToIDR["USD"]) {
    for (const s of STABLECOINS) {
      if (!fxToIDR[s]) fxToIDR[s] = fxToIDR["USD"] as number;
    }
  }
  const baseCurrency = state.baseCurrency;
  const buyFeePct = state.buyFeePct;
  const sellFeePct = state.sellFeePct;
  const positionStatus = state.positionStatus;

  const EXCHANGE_MAP: Record<
    string,
    { country: string; exchange: string; mic: string; suffix: string; currency: string; currencySymbol: string }
  > = {};
  state.refTable.forEach((r) => {
    EXCHANGE_MAP[r.mic] = {
      country: r.country,
      exchange: r.exchange,
      mic: r.mic,
      suffix: r.suffix_yahoo,
      currency: r.currency,
      currencySymbol: r.currency_symbol,
    };
  });
  const CCY_SYMBOL: Record<string, string> = {};
  state.refTable.forEach((r) => {
    if (r.currency) CCY_SYMBOL[r.currency] = currencySymbolFor(r.currency, r.currency_symbol);
  });
  CCY_SYMBOL["IDR"] = "Rp";

  let xirrIncomplete = false;

  function baseSymbol(): string {
    return CCY_SYMBOL[baseCurrency] || currencySymbolFor(baseCurrency) || baseCurrency + " ";
  }

  function currencyOf(mic: string | undefined | null): string {
    const ex = mic ? EXCHANGE_MAP[mic] : undefined;
    return ex ? ex.currency : "";
  }

  function getYahooSymbol(ticker: string, mic: string): string {
    const ex = EXCHANGE_MAP[mic];
    return ex ? ticker + (ex.suffix || "") : ticker;
  }

  function quoteCurrency(ticker: string | undefined | null, mic: string | undefined | null): string {
    const live = prices[getYahooSymbol(ticker || "", mic || "")];
    if (live && live.currency) return String(live.currency).toUpperCase();
    // The exchange's currency wins over the ticker-suffix guess below: an
    // equity ticker can end in a currency code by coincidence (WINR on XIDX
    // ends in "INR" but trades in IDR), and guessing from the suffix priced
    // its BUY at the INR rate. The suffix guess is only for listings whose
    // exchange has no currency of its own — crypto pairs like BTCUSDT.
    const exchangeCurrency = currencyOf(mic);
    if (exchangeCurrency) return exchangeCurrency;
    const t = String(ticker || "").toUpperCase();
    const quotes = [
      "USDT", "USDC", "DAI", "USD", "EUR", "KRW", "JPY", "GBP", "AUD", "CAD",
      "CHF", "SGD", "HKD", "TWD", "THB", "INR", "BRL", "MXN", "ZAR", "BTC", "ETH",
    ];
    for (const q of quotes) {
      if (t.length > q.length && t.endsWith(q)) return q;
    }
    return "";
  }

  function tradeFxToIDR(t: Trade): number {
    if (t && typeof t.fxToIDR === "number" && t.fxToIDR > 0) {
      const q = t.currency || quoteCurrency(t.ticker, t.mic);
      if (t.fxToIDR === 1 && q && q !== "IDR" && fxToIDR[q]) return fxToIDR[q] as number;
      return t.fxToIDR;
    }
    if (t && (isCashAction(t.action) || t.action === "DIVIDEND" || t.action === "FEE")) {
      return (t.currency ? fxToIDR[t.currency] : undefined) || 1;
    }
    return fxToIDR[quoteCurrency(t.ticker, t.mic)] || 1;
  }

  function tradeFx(t: Trade): number {
    return tradeFxToIDR(t) / (fxToIDR[baseCurrency] || 1);
  }

  function fxRate(ccy: string | undefined | null): number {
    if (!ccy) return 1;
    const r = fxToIDR[ccy];
    if (!r) return 1;
    return r / (fxToIDR[baseCurrency] || 1);
  }

  function isGrant(t: Trade | null | undefined): boolean {
    return !!(
      t &&
      ((t.action === "BUY" && Number(t.price) === 0) ||
        ((t.action === "WARRANT" || t.action === "RIGHT") && t.subAction === "GRANT"))
    );
  }

  function isExerciseBuy(t: Trade | null | undefined): boolean {
    return !!(t && t.action === "BUY" && t.noCash === true);
  }

  function feePctFor(t: Trade): number {
    if (t && typeof t.feePct === "number" && t.feePct >= 0) return t.feePct;
    if (isGrant(t)) return 0;
    if (isExerciseBuy(t)) return 0;
    return t.action === "BUY" ? buyFeePct : sellFeePct;
  }

  function isLedgerTrade(t: Trade, byId: Map<string, Trade>): boolean {
    if (t.isSplit) return true;
    if (t.mergedFrom && t.mergedFrom.length) return false;
    if (!t.consolidatedInto) return true;
    const target = byId.get(t.consolidatedInto);
    if (!target) return false;
    if (target.isSplit) return false;
    return true;
  }

  type ExerciseTransfer = { writeOffId: string; destTicker?: string; mic?: string; cost: number; costBase: number };
  let exerciseTransfersCache: ExerciseTransfer[] | null = null;

  function exerciseBasisTransfers(): ExerciseTransfer[] {


    if (exerciseTransfersCache) return exerciseTransfersCache;
    const out: ExerciseTransfer[] = [];
    const srcKeys = new Set<string>();
    trades.forEach((t) => {
      if (
        (t.action === "WARRANT" || t.action === "RIGHT") &&
        t.subAction === "EXERCISE" &&
        !t.consolidatedInto &&
        t.ticker &&
        t.mic
      ) {
        srcKeys.add(t.ticker + "|" + t.mic);
      }
    });
    srcKeys.forEach((k) => {
      const [ticker = "", mic = ""] = k.split("|");
      const byId = new Map(trades.map((t) => [t.id, t]));
      const active = trades
        .filter((t) => t.ticker === ticker && t.mic === mic && isLedgerTrade(t, byId))
        .sort(compareBalanceOrder);
      let q = 0;
      let c = 0;
      let cb = 0;
      active.forEach((t) => {
        if (t.action === "WARRANT" || t.action === "RIGHT") {
          if (t.subAction === "GRANT") {
            q += t.qty ?? 0;
          } else if (t.subAction === "EXERCISE") {
            const covered = Math.max(0, Math.min(t.qty ?? 0, q));
            if (covered > 1e-7 && q > 0) {
              const avg = c / q;
              const avgB = cb / q;
              out.push({ writeOffId: t.id, destTicker: t.destTicker, mic: t.mic, cost: avg * covered, costBase: avgB * covered });
              q -= covered;
              c -= avg * covered;
              cb -= avgB * covered;
            } else {
              out.push({ writeOffId: t.id, destTicker: t.destTicker, mic: t.mic, cost: 0, costBase: 0 });
            }
          } else if (t.subAction === "EXPIRED") {
            const covered = Math.max(0, Math.min(t.qty ?? 0, q));
            if (covered > 1e-7 && q > 0) {
              const avg = c / q;
              const avgB = cb / q;
              q -= covered;
              c -= avg * covered;
              cb -= avgB * covered;
            }
          }
        } else if (t.action === "BUY") {
          const fee = (t.price ?? 0) * (t.qty ?? 0) * (feePctFor(t) / 100);
          const cost = (t.price ?? 0) * (t.qty ?? 0) + fee;
          c += cost;
          cb += cost * tradeFx(t);
          q += t.qty ?? 0;
        } else if (t.action === "SELL") {
          const covered = Math.max(0, Math.min(t.qty ?? 0, q));
          if (covered > 1e-7 && q > 0) {
            const avg = c / q;
            const avgB = cb / q;
            q -= covered;
            c -= avg * covered;
            cb -= avgB * covered;
          }
        }
      });
    });
    exerciseTransfersCache = out;
    return out;
  }

  function calculateTickerPosition(ticker: string, mic: string): Position | null {
    const allTickerTrades = trades.filter((t) => t.ticker === ticker && t.mic === mic);
    const myDividends = trades.filter((t) => t.action === "DIVIDEND" && t.ticker === ticker);
    if (allTickerTrades.length === 0 && myDividends.length === 0) return null;

    const allMap = new Map<string, Trade>();
    allTickerTrades.forEach((t) => {
      allMap.set(t.id, t);
    });

    const posCcyForDiv = currencyOf(mic);
    const baseRateForDiv = fxToIDR[baseCurrency] || 1;
    let realizedFromDividends = 0;
    let realizedFromDividendsBase = 0;
    myDividends.forEach((t) => {
      const divIDR = (t.amount ?? 0) * tradeFxToIDR(t);
      realizedFromDividends += divIDR / (fxToIDR[posCcyForDiv] || 1);
      realizedFromDividendsBase += divIDR / baseRateForDiv;
    });

    const activeTrades = allTickerTrades.filter((t) => isLedgerTrade(t, allMap));
    const sorted = [...activeTrades].sort(compareBalanceOrder);

    let totalBuyQty = 0;
    let totalBuyCost = 0;
    let totalBuyCostBase = 0;
    let shortQty = 0;
    let shortProceeds = 0;
    let shortProceedsBase = 0;
    let realizedTrading = 0;
    let realizedTradingBase = 0;
    let oversold = false;
    let oversoldQty = 0;
    const oversoldFeeLoss = 0;
    const oversoldFeeLossBase = 0;
    let buyGrossAcc = 0;
    let buyGrossBaseAcc = 0;
    let sellGrossAcc = 0;
    let sellGrossBaseAcc = 0;
    let exerciseCostOut = 0;
    let exerciseCostOutBase = 0;


    interface PendingSell {
      qty: number;
      proceeds: number;
      proceedsBase: number;
    }
    let pendingSells: PendingSell[] = [];
    let pendingDay: number | null = null;
    const flushPendingAsShort = () => {
      pendingSells.forEach((p) => {
        oversold = true;
        oversoldQty += p.qty;
        realizedTrading += p.proceeds;
        realizedTradingBase += p.proceedsBase;
        shortQty += p.qty;
        shortProceeds += p.proceeds;
        shortProceedsBase += p.proceedsBase;
        sellGrossAcc += p.proceeds;
        sellGrossBaseAcc += p.proceedsBase;
      });
      pendingSells = [];
    };
    const tryCoverPending = () => {
      while (pendingSells.length > 0 && (pendingSells[0]?.qty ?? Infinity) <= totalBuyQty + 1e-7) {
        const p = pendingSells.shift() as PendingSell;
        if (totalBuyQty > 0) {
          const avgCost = totalBuyCost / totalBuyQty;
          const avgCostBase = totalBuyCostBase / totalBuyQty;
          const costSold = avgCost * p.qty;
          const costSoldBase = avgCostBase * p.qty;
          realizedTrading += p.proceeds - costSold;
          realizedTradingBase += p.proceedsBase - costSoldBase;
          totalBuyQty -= p.qty;
          totalBuyCost -= costSold;
          totalBuyCostBase -= costSoldBase;
        } else {
          realizedTrading += p.proceeds;
          realizedTradingBase += p.proceedsBase;
        }
        sellGrossAcc += p.proceeds;
        sellGrossBaseAcc += p.proceedsBase;
      }
    };
    const pendSell = (t: Trade, fx: number, feePctSnap: number) => {
      const fee = (t.price ?? 0) * (t.qty ?? 0) * (feePctSnap / 100);
      const proceeds = (t.price ?? 0) * (t.qty ?? 0) - fee;
      pendingSells.push({ qty: t.qty ?? 0, proceeds, proceedsBase: proceeds * fx });
    };

    sorted.forEach((t) => {
      const fx = tradeFx(t);
      const feePctSnap = feePctFor(t);
      const day = tradeDateValue(t.date);
      if (pendingDay !== null && day !== pendingDay) flushPendingAsShort();
      pendingDay = day;

      if (t.action === "WARRANT" || t.action === "RIGHT") {
        if (t.subAction === "GRANT") {
          totalBuyQty += t.qty ?? 0;
          tryCoverPending();
        } else if (t.subAction === "EXERCISE") {
          const coveredQty = Math.max(0, Math.min(t.qty ?? 0, totalBuyQty));
          if (coveredQty > 1e-7 && totalBuyQty > 0) {
            const avgCost = totalBuyCost / totalBuyQty;
            const avgCostBase = totalBuyCostBase / totalBuyQty;
            exerciseCostOut += avgCost * coveredQty;
            exerciseCostOutBase += avgCostBase * coveredQty;
            totalBuyQty -= coveredQty;
            totalBuyCost -= avgCost * coveredQty;
            totalBuyCostBase -= avgCostBase * coveredQty;
          }
        } else if (t.subAction === "EXPIRED") {
          const coveredQty = Math.max(0, Math.min(t.qty ?? 0, totalBuyQty));
          if (coveredQty > 1e-7 && totalBuyQty > 0) {
            const avgCost = totalBuyCost / totalBuyQty;
            const avgCostBase = totalBuyCostBase / totalBuyQty;
            realizedTrading -= avgCost * coveredQty;
            realizedTradingBase -= avgCostBase * coveredQty;
            totalBuyQty -= coveredQty;
            totalBuyCost -= avgCost * coveredQty;
            totalBuyCostBase -= avgCostBase * coveredQty;
          }
        }
        return;
      }

      if (t.action === "BUY") {
        const fee = (t.price ?? 0) * (t.qty ?? 0) * (feePctSnap / 100);
        const cost = (t.price ?? 0) * (t.qty ?? 0) + fee;
        totalBuyCost += cost;
        totalBuyCostBase += cost * fx;
        totalBuyQty += t.qty ?? 0;
        buyGrossAcc += cost;
        buyGrossBaseAcc += cost * fx;
        tryCoverPending();
      } else if (t.action === "SELL") {
        if (pendingSells.length > 0) {
          pendSell(t, fx, feePctSnap);
        } else if ((t.qty ?? 0) <= totalBuyQty + 1e-7) {
          const coveredQty = t.qty ?? 0;
          const avgCost = totalBuyQty > 0 ? totalBuyCost / totalBuyQty : 0;
          const avgCostBase = totalBuyQty > 0 ? totalBuyCostBase / totalBuyQty : 0;
          const fee = (t.price ?? 0) * coveredQty * (feePctSnap / 100);
          const proceeds = (t.price ?? 0) * coveredQty - fee;
          const costSold = avgCost * coveredQty;
          const costSoldBase = avgCostBase * coveredQty;
          realizedTrading += proceeds - costSold;
          realizedTradingBase += proceeds * fx - costSoldBase;
          sellGrossAcc += proceeds;
          sellGrossBaseAcc += proceeds * fx;
          totalBuyQty -= coveredQty;
          totalBuyCost -= costSold;
          totalBuyCostBase -= costSoldBase;
        } else {
          pendSell(t, fx, feePctSnap);
        }
      }
    });
    flushPendingAsShort();

    exerciseBasisTransfers()
      .filter(
        (tr) =>
          tr.destTicker === ticker &&
          tr.mic === mic &&
          trades.some((b) => b.action === "BUY" && b.linkedExerciseId === tr.writeOffId),
      )
      .forEach((tr) => {
        totalBuyCost += tr.cost;
        totalBuyCostBase += tr.costBase;
        buyGrossAcc += tr.cost;
        buyGrossBaseAcc += tr.costBase;
      });

    const avgBuyPrice = totalBuyQty > 0 ? totalBuyCost / totalBuyQty : 0;
    const avgBuyPriceBase = totalBuyQty > 0 ? totalBuyCostBase / totalBuyQty : 0;

    const realizedTradingOnly = realizedTrading;
    const realizedTradingOnlyBase = realizedTradingBase;
    const totalBuyGross = buyGrossAcc;
    const totalBuyGrossBase = buyGrossBaseAcc;
    const totalSellGross = sellGrossAcc;
    const totalSellGrossBase = sellGrossBaseAcc;
    const reconciledCostBasis =
      totalBuyGross - totalSellGross + realizedTradingOnly + oversoldFeeLoss - exerciseCostOut;
    const reconciledCostBasisBase =
      totalBuyGrossBase - totalSellGrossBase + realizedTradingOnlyBase + oversoldFeeLossBase - exerciseCostOutBase;
    const costBasisDiff = reconciledCostBasis - totalBuyCost;
    const costBasisDiffBase = reconciledCostBasisBase - totalBuyCostBase;

    const pStatus = validPositionStatus(positionStatus[ticker + "|" + mic]);
    let finalQty = totalBuyQty;
    let finalCost = totalBuyCost;
    let finalCostBase = totalBuyCostBase;
    let finalAvg = avgBuyPrice;
    let finalAvgBase = avgBuyPriceBase;
    let finalShortQty = shortQty;
    let finalShortProceeds = shortProceeds;
    let finalShortProceedsBase = shortProceedsBase;
    let finalRealized = realizedTradingOnly + realizedFromDividends;
    let finalRealizedBase = realizedTradingOnlyBase + realizedFromDividendsBase;
    let writeOff = 0;
    let writeOffBase = 0;
    let writeOffQty = 0;
    if (pStatus === "DELISTED") {
      writeOff = totalBuyCost;
      writeOffBase = totalBuyCostBase;
      writeOffQty = totalBuyQty;
      finalQty = 0;
      finalCost = 0;
      finalCostBase = 0;
      finalAvg = 0;
      finalAvgBase = 0;
      finalShortQty = 0;
      finalShortProceeds = 0;
      finalShortProceedsBase = 0;
      finalRealized -= totalBuyCost;
      finalRealizedBase -= totalBuyCostBase;
    }

    return {
      ticker,
      mic,
      currency: quoteCurrency(ticker, mic),
      qty: finalQty,
      shortQty: finalShortQty,
      shortProceeds: finalShortProceeds,
      shortProceedsBase: finalShortProceedsBase,
      totalBuyCost: finalCost,
      avgBuyPrice: finalAvg,
      realizedPnl: finalRealized,
      realizedTrading,
      realizedFromDividends,
      realizedTradingOnly,
      totalBuyCostBase: finalCostBase,
      avgBuyPriceBase: finalAvgBase,
      realizedPnlBase: finalRealizedBase,
      realizedTradingBase,
      realizedFromDividendsBase,
      realizedTradingOnlyBase,
      oversold,
      oversoldQty,
      oversoldFeeLoss,
      oversoldFeeLossBase,
      totalBuyGross,
      totalBuyGrossBase,
      totalSellGross,
      totalSellGrossBase,
      exerciseCostOut,
      exerciseCostOutBase,
      reconciledCostBasis: pStatus === "DELISTED" ? 0 : reconciledCostBasis,
      reconciledCostBasisBase: pStatus === "DELISTED" ? 0 : reconciledCostBasisBase,
      costBasisDiff: pStatus === "DELISTED" ? 0 : costBasisDiff,
      costBasisDiffBase: pStatus === "DELISTED" ? 0 : costBasisDiffBase,
      status: pStatus,
      writeOff,
      writeOffBase,
      writeOffQty,
    };
  }

  let positionsCache: Record<string, Position> | null = null;

  function calculatePositions(): Record<string, Position> {


    if (positionsCache) return positionsCache;
    const computed = computePositions();
    positionsCache = computed;
    return computed;
  }

  function computePositions(): Record<string, Position> {
    const keys = new Set<string>();
    trades.forEach((t) => {
      if (t.ticker && t.mic) keys.add(t.ticker + "|" + t.mic);
      if (t.destTicker && t.mic) keys.add(t.destTicker + "|" + t.mic);
    });
    const result: Record<string, Position> = {};
    keys.forEach((k) => {
      const [ticker = "", mic = ""] = k.split("|");
      const pos = calculateTickerPosition(ticker, mic);
      if (pos) result[k] = pos;
    });

    const transfers = exerciseBasisTransfers();
    const legacyAdditions: Record<string, { qty: number; cost: number; costBase: number }> = {};
    trades.forEach((t) => {
      if (
        (t.action === "WARRANT" || t.action === "RIGHT") &&
        t.subAction === "EXERCISE" &&
        !t.consolidatedInto &&
        t.destTicker
      ) {
        const hasBuyLeg = trades.some((b) => b.action === "BUY" && b.linkedExerciseId === t.id);
        if (hasBuyLeg) return;
        const key = t.destTicker + "|" + (t.mic ?? "");
        const tr = transfers.find((x) => x.writeOffId === t.id) || { cost: 0, costBase: 0 };
        if (!legacyAdditions[key]) legacyAdditions[key] = { qty: 0, cost: 0, costBase: 0 };
        const add = legacyAdditions[key] as { qty: number; cost: number; costBase: number };
        add.qty += t.qty ?? 0;
        add.cost += (t.qty ?? 0) * (t.price ?? 0) + tr.cost;
        add.costBase += (t.qty ?? 0) * (t.price ?? 0) * tradeFx(t) + tr.costBase;
      }
    });

    Object.entries(legacyAdditions).forEach(([key, add]) => {
      if (!result[key]) {
        const [tk = "", mc = ""] = key.split("|");
        result[key] = {
          ticker: tk,
          mic: mc,
          currency: quoteCurrency(tk, mc),
          qty: 0,
          totalBuyCost: 0,
          totalBuyCostBase: 0,
          shortQty: 0,
          shortProceeds: 0,
          shortProceedsBase: 0,
          avgBuyPrice: 0,
          avgBuyPriceBase: 0,
          realizedPnl: 0,
          realizedTrading: 0,
          realizedFromDividends: 0,
          realizedTradingOnly: 0,
          realizedPnlBase: 0,
          realizedTradingBase: 0,
          realizedFromDividendsBase: 0,
          realizedTradingOnlyBase: 0,
          oversold: false,
          oversoldQty: 0,
          oversoldFeeLoss: 0,
          oversoldFeeLossBase: 0,
          totalBuyGross: 0,
          totalBuyGrossBase: 0,
          totalSellGross: 0,
          totalSellGrossBase: 0,
          exerciseCostOut: 0,
          exerciseCostOutBase: 0,
          reconciledCostBasis: 0,
          reconciledCostBasisBase: 0,
          costBasisDiff: 0,
          costBasisDiffBase: 0,
          status: null,
          writeOff: 0,
          writeOffBase: 0,
          writeOffQty: 0,
        };
      }
      const pos = result[key] as Position;
      pos.qty += add.qty;
      pos.totalBuyCost += add.cost;
      pos.totalBuyCostBase += add.costBase;
      pos.avgBuyPrice = pos.qty > 0 ? pos.totalBuyCost / pos.qty : 0;
      pos.avgBuyPriceBase = pos.qty > 0 ? pos.totalBuyCostBase / pos.qty : 0;
      pos.totalBuyGross = pos.totalBuyCost;
      pos.totalBuyGrossBase = pos.totalBuyCostBase;
      pos.reconciledCostBasis = pos.totalBuyCost;
      pos.reconciledCostBasisBase = pos.totalBuyCostBase;
    });

    return result;
  }

  interface CashEvent {
    seq: number;
    date: string;
    action: string;
    balancePriority: number;
    amountIDR: number;
  }

  function buildCashEvents(): CashEvent[] {
    const events: CashEvent[] = [];
    const byId = new Map(trades.map((t) => [t.id, t]));

    trades.forEach((t) => {
      if (t.action === "DEPOSIT") {
        events.push({ seq: t.seq || 0, date: t.date, action: t.action, balancePriority: 0, amountIDR: (t.amount ?? 0) * tradeFxToIDR(t) });
      } else if (t.action === "WITHDRAW") {
        events.push({ seq: t.seq || 0, date: t.date, action: t.action, balancePriority: 1, amountIDR: -(t.amount ?? 0) * tradeFxToIDR(t) });
      } else if (t.action === "DIVIDEND") {
        events.push({ seq: t.seq || 0, date: t.date, action: t.action, balancePriority: 0, amountIDR: (t.amount ?? 0) * tradeFxToIDR(t) });
      } else if (t.action === "FEE") {
        events.push({ seq: t.seq || 0, date: t.date, action: t.action, balancePriority: 1, amountIDR: -(t.amount ?? 0) * tradeFxToIDR(t) });
      } else if (t.action === "REFUND" || t.action === "GRANT") {
        events.push({ seq: t.seq || 0, date: t.date, action: t.action, balancePriority: 0, amountIDR: (t.amount ?? 0) * tradeFxToIDR(t) });
      }
    });

    const heldQty: Record<string, number> = {};
    const sorted = [...trades].sort(compareBalanceOrder);
    sorted.forEach((t) => {
      const isStockEvent =
        t.action === "BUY" ||
        t.action === "SELL" ||
        ((t.action === "WARRANT" || t.action === "RIGHT") &&
          (t.subAction === "GRANT" || t.subAction === "EXERCISE" || t.subAction === "EXPIRED"));
      if (!isStockEvent) return;
      if (!isLedgerTrade(t, byId)) return;

      const key = (t.ticker || "") + "|" + (t.mic || "");
      const fx = tradeFxToIDR(t);
      const feePctSnap = feePctFor(t);

      if (t.action === "BUY") {
        if (!t.noCash) {
          const fee = (t.qty ?? 0) * (t.price ?? 0) * (feePctSnap / 100);
          if ((t.qty ?? 0) * (t.price ?? 0) + fee > 0) {
            events.push({ seq: t.seq || 0, date: t.date, action: "BUY", balancePriority: 1, amountIDR: -((t.qty ?? 0) * (t.price ?? 0) + fee) * fx });
          }
        }
        heldQty[key] = (heldQty[key] || 0) + (t.qty ?? 0);
      } else if (t.action === "SELL") {
        const fee = (t.qty ?? 0) * (t.price ?? 0) * (feePctSnap / 100);
        events.push({ seq: t.seq || 0, date: t.date, action: "SELL", balancePriority: 0, amountIDR: ((t.qty ?? 0) * (t.price ?? 0) - fee) * fx });
        heldQty[key] = (heldQty[key] || 0) - (t.qty ?? 0);
      } else if (t.action === "WARRANT" || t.action === "RIGHT") {
        if (t.subAction === "GRANT") {
          heldQty[key] = (heldQty[key] || 0) + (t.qty ?? 0);
        } else if (t.subAction === "EXERCISE") {
          const cost = (t.qty ?? 0) * (t.price ?? 0);
          if (cost > 0) {
            events.push({ seq: t.seq || 0, date: t.date, action: t.action, balancePriority: 1, amountIDR: -cost * fx });
          }
          heldQty[key] = Math.max(0, (heldQty[key] || 0) - (t.qty ?? 0));
          if (t.destTicker) {
            const destKey = t.destTicker + "|" + (t.mic || "");
            heldQty[destKey] = (heldQty[destKey] || 0) + (t.qty ?? 0);
          }
        } else if (t.subAction === "EXPIRED") {
          heldQty[key] = Math.max(0, (heldQty[key] || 0) - (t.qty ?? 0));
        }
      }
    });

    return events;
  }

  function compareCashEventOrder(a: CashEvent, b: CashEvent): number {
    const dateDiff = tradeDateValue(a.date) - tradeDateValue(b.date);
    if (dateDiff !== 0) return dateDiff;
    return (a.seq || 0) - (b.seq || 0);
  }

  function cashRunningLowIDR(): { low: number; lowDate: string | null; final: number } {
    const events = buildCashEvents().sort(compareCashEventOrder);
    let bal = 0;
    let low = 0;
    let lowDate: string | null = null;
    events.forEach((e) => {
      bal += e.amountIDR;
      if (bal < low) {
        low = bal;
        lowDate = e.date;
      }
    });
    return { low, lowDate, final: bal };
  }

  function calculateCashBalanceIDR(cutoffSeq?: number): number {
    let creditIDR = 0;
    let debitIDR = 0;
    const byId = new Map(trades.map((t) => [t.id, t]));

    trades.forEach((t) => {
      if (cutoffSeq !== undefined && !(t.seq < cutoffSeq)) return;
      if (!isLedgerTrade(t, byId)) return;

      const fx = tradeFxToIDR(t);
      const qty = t.qty ?? 0;
      if (t.action === "DEPOSIT" || t.action === "DIVIDEND" || t.action === "REFUND" || t.action === "GRANT") {
        creditIDR += (t.amount ?? 0) * fx;
      } else if (t.action === "WITHDRAW" || t.action === "FEE") {
        debitIDR += (t.amount ?? 0) * fx;
      } else if (t.action === "BUY" && !t.noCash) {
        debitIDR += (qty * (t.price ?? 0) + qty * (t.price ?? 0) * (feePctFor(t) / 100)) * fx;
      } else if (t.action === "SELL") {
        creditIDR += (qty * (t.price ?? 0) - qty * (t.price ?? 0) * (feePctFor(t) / 100)) * fx;
      } else if ((t.action === "WARRANT" || t.action === "RIGHT") && t.subAction === "EXERCISE") {
        debitIDR += (t.qty ?? 0) * (t.price ?? 0) * fx;
      }
    });

    return creditIDR - debitIDR;
  }

  function netContributionIDR(): number {
    let net = 0;
    trades.forEach((t) => {
      if (!isXirrEligible(t.action)) return;
      const fx = tradeFxToIDR(t);
      if (t.action === "DEPOSIT") net += (t.amount ?? 0) * fx;
      else if (t.action === "WITHDRAW") net -= (t.amount ?? 0) * fx;
    });
    return net;
  }

  function totalIncomeIDR(): number {
    let income = 0;
    trades.forEach((t) => {
      if (t.action !== "DIVIDEND") return;
      income += (t.amount ?? 0) * tradeFxToIDR(t);
    });
    return income;
  }

  function totalFeesIDR(): number {
    let fees = 0;
    trades.forEach((t) => {
      if (t.action !== "FEE") return;
      fees += (t.amount ?? 0) * tradeFxToIDR(t);
    });
    return fees;
  }

  function heldQtyBefore(trade: { id: string; ticker?: string; mic?: string; date: string; seq: number }): number {
    const byId = new Map(trades.map((t) => [t.id, t]));
    let held = 0;
    const prefix = trades
      .filter(
        (t) =>
          t.id !== trade.id &&
          t.ticker === trade.ticker &&
          t.mic === trade.mic &&
          isLedgerTrade(t, byId) &&
          (t.date < trade.date || (t.date === trade.date && t.seq < trade.seq)),
      )
      .sort(compareBalanceOrder);
    for (const t of prefix) {
      if (t.action === "BUY") held += t.qty ?? 0;
      else if (t.action === "SELL") held = Math.max(0, held - (t.qty ?? 0));
      else if (t.action === "WARRANT" || t.action === "RIGHT") {
        if (t.subAction === "GRANT") held += t.qty ?? 0;
        else if (t.subAction === "EXERCISE" || t.subAction === "EXPIRED") held = Math.max(0, held - (t.qty ?? 0));
      }
    }
    return held;
  }

  function sellLaterShortInfo(trade: Trade): { shortfall: number; date: string } | null {
    const byId = new Map(trades.map((t) => [t.id, t]));
    const list = trades
      .filter((t) => t.ticker === trade.ticker && t.mic === trade.mic && isLedgerTrade(t, byId))
      .sort(compareBalanceOrder);
    let qWith = 0;
    let qWithout = 0;
    for (const t of list) {
      let delta = 0;
      if (t.action === "BUY") delta = t.qty ?? 0;
      else if (t.action === "SELL") delta = -(t.qty ?? 0);
      else if (t.action === "WARRANT" || t.action === "RIGHT") {
        if (t.subAction === "GRANT") delta = t.qty ?? 0;
        else if (t.subAction === "EXERCISE" || t.subAction === "EXPIRED") delta = -(t.qty ?? 0);
      }
      qWith += delta;
      if (t.id !== trade.id) qWithout += delta;
      if (qWith < -QTY_EPS && qWithout >= -QTY_EPS) return { shortfall: -qWith, date: t.date };
    }
    return null;
  }

  function minRunningQty(ticker: string, mic: string): number {
    const byId = new Map(trades.map((t) => [t.id, t]));
    const list = trades
      .filter((t) => t.ticker === ticker && t.mic === mic && isLedgerTrade(t, byId))
      .sort(compareBalanceOrder);
    let q = 0;
    let min = 0;
    for (const t of list) {
      if (t.action === "BUY") q += t.qty ?? 0;
      else if (t.action === "SELL") q -= t.qty ?? 0;
      else if (t.action === "WARRANT" || t.action === "RIGHT") {
        if (t.subAction === "GRANT") q += t.qty ?? 0;
        else if (t.subAction === "EXERCISE" || t.subAction === "EXPIRED") q -= t.qty ?? 0;
      }
      if (q < min) min = q;
    }
    return min;
  }
  function grossDepositsIDR(): number {
    let sum = 0;
    trades.forEach((t) => {
      if (t.action === "DEPOSIT") sum += (t.amount ?? 0) * tradeFxToIDR(t);
    });
    return sum;
  }
  function grossWithdrawalsIDR(): number {
    let sum = 0;
    trades.forEach((t) => {
      if (t.action === "WITHDRAW") sum += (t.amount ?? 0) * tradeFxToIDR(t);
    });
    return sum;
  }
  function xirr(cashflows: { amount: number; date: string }[], guess = 0.1): number | null {
    if (!cashflows || cashflows.length < 2) return null;
    if (cashflows.some((cf) => !Number.isFinite(tradeDateValue(cf.date)))) return null;
    const sorted = [...cashflows].sort((a, b) => tradeDateValue(a.date) - tradeDateValue(b.date));
    const d0 = tradeDateValue((sorted[0] as { date: string }).date);
    const flows = sorted.map((cf) => ({
      t: (tradeDateValue(cf.date) - d0) / (365 * 24 * 60 * 60 * 1000),
      amount: cf.amount,
    }));
    if (!flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
    const maxT = flows.reduce((m, f) => Math.max(m, Math.abs(f.t)), 0);
    if (maxT < 1e-9) return null;
    const scale = flows.reduce((s, f) => s + Math.abs(f.amount), 0) || 1;
    const tol = 1e-9 * scale;
    const npv = (rate: number) => {
      let f = 0;
      let df = 0;
      for (const cf of flows) {
        const denom = Math.pow(1 + rate, cf.t);
        if (!isFinite(denom)) return { f: NaN, df: NaN };
        f += cf.amount / denom;
        df += (-cf.t * cf.amount) / (denom * (1 + rate));
      }
      return { f, df };
    };
    let rate = guess;
    for (let i = 0; i < 100; i++) {
      if (!isFinite(rate) || rate <= -1) return null;
      const { f, df } = npv(rate);
      if (!isFinite(f) || !isFinite(df)) return null;
      if (Math.abs(f) <= tol) {
        if (Math.abs(df) < 1e-12) return null;
        return rate * 100;
      }
      if (df === 0) return null;
      const newRate = rate - f / df;
      if (!isFinite(newRate) || newRate <= -1) return null;
      rate = newRate;
    }
    const { f } = npv(rate);
    if (isFinite(f) && Math.abs(f) <= tol && isFinite(rate) && rate > -1) return rate * 100;
    return null;
  }

  function xirrTimeSpanDays(cashflows: { amount: number; date: string }[]): number {
    if (!cashflows || cashflows.length < 2) return 0;
    const times = cashflows.map((cf) => tradeDateValue(cf.date)).filter((v) => Number.isFinite(v));
    if (times.length < 2) return 0;
    return (Math.max(...times) - Math.min(...times)) / (24 * 60 * 60 * 1000);
  }

  function buildXirrCashflows(): { amount: number; date: string }[] {
    xirrIncomplete = false;
    const cashflows: { amount: number; date: string }[] = [];
    const hasCapitalTx = trades.some((t) => isXirrEligible(t.action));
    const today = localDateKey();
    const baseRate = fxToIDR[baseCurrency] || 1;

    if (hasCapitalTx) {
      trades.forEach((t) => {
        if (!isXirrEligible(t.action)) return;
        if (t.action === "DEPOSIT") {
          cashflows.push({ amount: -(t.amount ?? 0) * tradeFx(t), date: t.date });
        } else if (t.action === "WITHDRAW") {
          cashflows.push({ amount: (t.amount ?? 0) * tradeFx(t), date: t.date });
        }
      });

      const pos = calculatePositions();
      const active = Object.values(pos).filter((p) => p.qty > 1e-7);
      let pvBase = 0;
      let missing = 0;
      active.forEach((p) => {
        if (isDerivativeTicker(p.ticker)) {
          pvBase += p.totalBuyCostBase;
          return;
        }
        const live = prices[getYahooSymbol(p.ticker, p.mic)];
        if (live && live.price !== undefined) {
          pvBase += (p.qty - p.shortQty) * live.price * fxRate(p.currency);
        } else missing++;
      });

      const cashBase = calculateCashBalanceIDR() / baseRate;
      if (missing === 0) {
        const exitValue = cashBase + pvBase * (1 - sellFeePct / 100);
        if (exitValue > 0) cashflows.push({ amount: exitValue, date: today });
      } else {
        xirrIncomplete = true;
        if (cashBase > 0) cashflows.push({ amount: cashBase, date: today });
      }
    } else {
      buildCashEvents().forEach((e) => {
        cashflows.push({ amount: e.amountIDR / baseRate, date: e.date });
      });
      const pos = calculatePositions();
      const active = Object.values(pos).filter((p) => p.qty > 1e-7);
      let liq = 0;
      let missing = 0;
      active.forEach((p) => {
        if (isDerivativeTicker(p.ticker)) {
          liq += p.totalBuyCostBase;
          return;
        }
        const live = prices[getYahooSymbol(p.ticker, p.mic)];
        if (live && live.price !== undefined) {
          const gross = (p.qty - p.shortQty) * live.price * fxRate(p.currency);
          liq += gross - gross * (sellFeePct / 100);
        } else missing++;
      });
      if (active.length > 0 && missing === 0 && liq > 0) {
        cashflows.push({ amount: liq, date: today });
      } else if (missing > 0) {
        xirrIncomplete = true;
      }
    }
    return cashflows;
  }

  function priceDateKey(entry: PriceEntry | undefined | null): string {
    if (!entry) return "";
    if (entry.priceDate) return String(entry.priceDate).slice(0, 10);
    if (entry.timestamp) {
      const date = new Date(entry.timestamp);
      if (!Number.isNaN(date.getTime())) return localDateKey(date);
    }
    return "";
  }

  function isPriceCurrentToday(entry: PriceEntry | undefined | null): boolean {
    return !!entry && entry.price != null && priceDateKey(entry) === localDateKey();
  }

  function getPriceItems(): { key: string; ticker: string; mic: string }[] {
    const items = new Map<string, { key: string; ticker: string; mic: string }>();
    const add = (ticker: string, mic: string) => {
      const st = positionStatus[ticker + "|" + mic];
      if (st === "SUSPENDED" || st === "DELISTED") return;
      const key = getYahooSymbol(ticker, mic);
      if (!items.has(key)) items.set(key, { key, ticker, mic });
    };
    const pos = calculatePositions();
    Object.values(pos).forEach((p) => {
      if (p.qty > 1e-7 && !isDerivativeTicker(p.ticker)) add(p.ticker, p.mic);
    });
    trades.forEach((t) => {
      if (!t.consolidatedInto && t.ticker && t.mic && !isDerivativeTicker(t.ticker)) add(t.ticker, t.mic);
    });
    return [...items.values()];
  }


  function realizedTotal(): number {
    const baseRate = fxToIDR[baseCurrency] || 1;
    const positionList = Object.values(calculatePositions());
    let realized = 0;
    positionList.forEach((p) => {
      realized += p.realizedPnlBase;
    });
    const held = new Set(positionList.map((p) => p.ticker));
    trades.forEach((t) => {
      if (t.action === "DIVIDEND" && !held.has(t.ticker ?? "")) {
        realized += ((t.amount ?? 0) * tradeFxToIDR(t)) / baseRate;
      }
    });
    return realized;
  }

  function snapshot(): Snapshot {
    const baseRate = fxToIDR[baseCurrency] || 1;
    const pos = calculatePositions();
    const positionList = Object.values(pos);
    const active = positionList.filter((p) => p.qty > 1e-7 || p.shortQty > 1e-7);
    const cryptoMics = new Set<string>();
    state.refTable.forEach((e) => {
      if (e.country === "CRYPTO") cryptoMics.add(e.mic);
    });
    let mv = 0;
    let cost = 0;
    let missing = 0;
    const rows: SnapshotRow[] = [];
    let todayPnl = 0;
    let todayPnlCount = 0;
    let todayPnlMissing = 0;
    const todayKey = localDateKey();
    let lastTs = "";
    Object.keys(prices || {}).forEach((k) => {
      const entry = prices[k];
      const ts = entry && (entry.timestamp || entry.priceDate);
      if (ts && ts > lastTs) lastTs = ts;
    });
    active.forEach((p) => {
      const deriv = isDerivativeTicker(p.ticker);
      const live = prices[getYahooSymbol(p.ticker, p.mic)];
      const c = p.totalBuyCostBase - p.shortProceedsBase;
      let v: number | null = null;
      let px: number | null = null;
      let pxBase: number | null = null;
      if (deriv) {
        v = p.totalBuyCostBase;
      } else if (live && live.price !== undefined) {
        px = live.price;
        pxBase = live.price * fxRate(p.currency);
        v = (p.qty - p.shortQty) * live.price * fxRate(p.currency);
        if (live.prevClose !== undefined && live.prevClose !== null && live.priceDate === todayKey) {
          todayPnl += (live.price - live.prevClose) * (p.qty - p.shortQty) * fxRate(p.currency);
          todayPnlCount++;
        } else {
          todayPnlMissing++;
        }
      } else {
        missing++;
      }
      cost += c;
      if (v !== null) mv += v;
      rows.push({
        ticker: p.ticker,
        mic: p.mic,
        name: (live && live.companyName) || "",
        qty: p.qty - p.shortQty,
        crypto: cryptoMics.has(p.mic),
        avg: p.avgBuyPriceBase,
        cost: c,
        value: v,
        price: px,
        priceBase: pxBase,
        ccy: p.currency,
        deriv,
        status: p.status,
        oversold: p.oversold,
      });
    });


    positionList.forEach((p) => {
      if (p.status !== "DELISTED") return;
      if (rows.some((r) => r.ticker === p.ticker && r.mic === p.mic)) return;
      const live = prices[getYahooSymbol(p.ticker, p.mic)];
      rows.push({
        ticker: p.ticker,
        mic: p.mic,
        name: (live && live.companyName) || "",
        qty: p.qty - p.shortQty,
        crypto: cryptoMics.has(p.mic),
        avg: p.writeOffQty > 1e-7 ? p.writeOffBase / p.writeOffQty : 0,
        cost: p.writeOffBase,
        value: 0,
        price: null,
        priceBase: null,
        ccy: p.currency,
        deriv: isDerivativeTicker(p.ticker),
        status: p.status,
        oversold: p.oversold,
      });
    });
    const cashIDR = calculateCashBalanceIDR();
    const cashBase = cashIDR / baseRate;
    const netContrib = netContributionIDR() / baseRate;
    let realized = 0;
    positionList.forEach((p) => {
      realized += p.realizedPnlBase;
    });
    const held = new Set(positionList.map((p) => p.ticker));
    trades.forEach((t) => {
      if (t.action === "DIVIDEND" && !held.has(t.ticker ?? "")) {
        realized += ((t.amount ?? 0) * tradeFxToIDR(t)) / baseRate;
      }
    });
    const low = cashRunningLowIDR();
    let irr: number | null = null;
    let irrNote = "";
    try {
      const cf = buildXirrCashflows();
      const both = cf.some((c) => c.amount < 0) && cf.some((c) => c.amount > 0);
      if (cf.length >= 2 && both && xirrTimeSpanDays(cf) >= 1 && !xirrIncomplete) {
        const r = xirr(cf);
        if (r !== null && isFinite(r)) irr = r;
      } else if (xirrIncomplete) irrNote = "Incomplete valuation — missing price";
      else if (cf.length < 2) irrNote = "Need more cashflows";
      else if (!both) irrNote = "Need in/out flows";
      else if (xirrTimeSpanDays(cf) < 1) irrNote = "Same-day only";
      else irrNote = "Cannot compute";
    } catch {
      irrNote = "Cannot compute";
    }


    let overviewProfit = 0;
    let overviewLoss = 0;
    positionList.forEach((p) => {
      if (isDerivativeTicker(p.ticker)) return;
      const live = prices[getYahooSymbol(p.ticker, p.mic)];
      if (!live || live.price === undefined) return;
      const value = (p.qty - p.shortQty) * live.price * fxRate(p.currency);
      const invested = p.totalBuyCostBase - p.shortProceedsBase;
      const diff = value - invested;
      if (diff > 0.5) overviewProfit++;
      else if (diff < -0.5) overviewLoss++;
    });

    let allocStocks = 0;
    let allocCrypto = 0;
    let allocOther = 0;
    rows.forEach((r) => {
      const v = r.value === null ? r.cost : r.value;
      if (r.deriv) allocOther += v;
      else if (r.crypto) allocCrypto += v;
      else allocStocks += v;
    });

    return {
      base: baseCurrency,
      sym: baseSymbol(),
      baseRate,
      rows,
      positions: positionList,
      mv,
      cost,
      missing,
      todayPnl,
      todayPnlCount,
      todayPnlMissing,
      cash: cashBase,
      cashIDR,
      netContrib,
      grossDeposits: grossDepositsIDR() / baseRate,
      grossWithdrawals: grossWithdrawalsIDR() / baseRate,
      totalPnl: cashBase + mv - netContrib,
      returnOnDeposits: grossDepositsIDR() > 0 ? ((cashBase + mv - netContrib) / (grossDepositsIDR() / baseRate)) * 100 : null,
      income: totalIncomeIDR() / baseRate,
      fees: totalFeesIDR() / baseRate,
      realized,
      irr,
      irrNote,
      cashLow: low.low / baseRate,
      cashLowDate: low.lowDate,
      lastTs,
      nTrades: trades.length,
      firstDate: trades.reduce((m, t) => (!m || t.date < m ? t.date : m), ""),
      overviewTotal: positionList.length,
      overviewProfit,
      overviewLoss,
      allocStocks,
      allocCrypto,
      allocCash: Math.max(cashBase, 0),
      allocOther,
    };
  }

  return {
    EXCHANGE_MAP,
    CCY_SYMBOL,
    baseSymbol,
    currencyOf,
    getYahooSymbol,
    quoteCurrency,
    tradeFxToIDR,
    tradeFx,
    fxRate,
    isGrant,
    isExerciseBuy,
    feePctFor,
    isLedgerTrade,
    exerciseBasisTransfers,
    calculateTickerPosition,
    calculatePositions,
    buildCashEvents,
    compareCashEventOrder,
    cashRunningLowIDR,
    calculateCashBalanceIDR,
    netContributionIDR,
    totalIncomeIDR,
    totalFeesIDR,
    heldQtyBefore,
    sellLaterShortInfo,
    minRunningQty,
    grossDepositsIDR,
    grossWithdrawalsIDR,
    xirr,
    xirrTimeSpanDays,
    buildXirrCashflows,
    priceDateKey,
    isPriceCurrentToday,
    getPriceItems,
    realizedTotal,
    snapshot,
    get xirrIncomplete() {
      return xirrIncomplete;
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;


export function decimalsForValue(n: number): number {
  const a = Math.abs(n);
  if (a === 0) return 2;
  return a >= 1 ? 2 : 4;
}

export function formatValue(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const dp = decimalsForValue(n);
  return n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

export function formatMoney(n: number | null | undefined, symbol = ""): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  return sign + symbol + formatValue(abs);
}

export function formatQty(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return formatValue(n);
}

export function formatPct(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return (n >= 0 ? "+" : "-") + formatValue(Math.abs(n)) + "%";
}

export function sortTradesByDate(list: Trade[], newestFirst = true): Trade[] {
  return list.sort((a, b) => {
    const dateDiff = tradeDateValue(a.date) - tradeDateValue(b.date);
    if (dateDiff !== 0) return newestFirst ? -dateDiff : dateDiff;
    const priorityDiff = balancePriority(a.action) - balancePriority(b.action);
    if (priorityDiff !== 0) return priorityDiff;
    return newestFirst ? (b.seq || 0) - (a.seq || 0) : (a.seq || 0) - (b.seq || 0);
  });
}
