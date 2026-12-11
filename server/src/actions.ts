import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import {
QTY_EPS,
STABLECOINS,
cashGuardWorse,
createEngine,
formatMoney,
formatQty,
formatValue,
localDateKey,
pad5,
type EngineState,
type PriceEntry,
type RefRow,
type Trade,
} from "./engine";
import { fetchWithTimeout } from "./net";
import { claimRevision, releaseRevision } from "./revision";
import demoSeedData from "./demo-seed.json";


const tradeSchema = z.object({
  id: z.string(),
  seq: z.number(),
  date: z.string(),
  action: z.string(),
  ticker: z.string().optional(),
  mic: z.string().optional(),
  subAction: z.string().optional(),
  destTicker: z.string().optional(),
  qty: z.number().optional(),
  price: z.number().optional(),
  feePct: z.number().optional(),
  currency: z.string().optional(),
  amount: z.number().optional(),
  fxToIDR: z.number().optional(),
  label: z.string().optional(),
  linkedExerciseId: z.string().optional(),
  consolidatedInto: z.string().optional(),
  mergedFrom: z.array(z.string()).optional(),
  isSplit: z.boolean().optional(),
  splitFrom: z.string().optional(),
  splitRatio: z.string().optional(),
  splitDate: z.string().optional(),
  splitRole: z.string().optional(),
  noCash: z.boolean().optional(),
});

const priceEntrySchema = z.object({
  price: z.number().optional(),
  prevClose: z.number().nullable().optional(),
  currency: z.string().optional(),
  companyName: z.string().optional(),
  priceDate: z.string().optional(),
  timestamp: z.string().optional(),
  source: z.string().optional(),
  tvSymbol: z.string().optional(),
});

const refRowSchema = z.object({
  country: z.string(),
  country_code: z.string(),
  exchange: z.string(),
  mic: z.string(),
  suffix_yahoo: z.string(),
  prefix_tradingview: z.string(),
  currency: z.string(),
  currency_symbol: z.string(),
});

const profileSummarySchema = z.object({
  name: z.string(),
  trades: z.number(),
  active: z.boolean(),
  firstDate: z.string().nullable(),
  lastDate: z.string().nullable(),
  revision: z.number().nullable(),
});

const widgetPanelId = z.enum(["chart", "overview", "performers", "allocation", "hero"]);

const widgetTopPanelResponse = z.object({
  seeded: z.boolean(),
  panel: widgetPanelId,
  benchName: z.string().nullable(),
  start: z.string(),
  end: z.string(),
  port: z.array(z.number()),
  bench: z.array(z.number().nullable()),
  portPct: z.number().nullable(),
  benchPct: z.number().nullable(),
  positions: z.number(),
  inProfit: z.number(),
  inLoss: z.number(),
  best: z.array(z.object({ ticker: z.string(), name: z.string(), pct: z.number() })),
  worst: z.array(z.object({ ticker: z.string(), name: z.string(), pct: z.number() })),
  alloc: z.array(z.object({ name: z.string(), pct: z.number() })),


  marketValue: z.number(),
  allTimeReturn: z.number().nullable(),
  xirr: z.number().nullable(),
  todayPnl: z.number().nullable(),
  todayPnlPct: z.number().nullable(),
  todayPnlCount: z.number(),
  totalInvestment: z.number(),
  unrealizedPnl: z.number(),
  realizedPnl: z.number(),
  balance: z.number(),
  totalEquity: z.number(),
  sym: z.string(),
});

const stateResponse = z.object({
  seeded: z.boolean(),
  profile: z.string(),
  profiles: z.array(profileSummarySchema),
  revision: z.number(),
  nextSeq: z.number(),
  baseCurrency: z.string(),
  buyFeePct: z.number(),
  sellFeePct: z.number(),
  fxToIDR: z.record(z.string(), z.number()),
  fxMeta: z.record(z.string(), z.string()),
  trades: z.array(tradeSchema),
  prices: z.record(z.string(), priceEntrySchema),
  positionStatus: z.record(z.string(), z.string()),
  refTable: z.array(refRowSchema),


  logos: z.record(z.string(), z.string().nullable()),
});

const okRevision = z.object({ ok: z.literal(true), revision: z.number() });
const okOnlyResponse = z.object({ ok: z.literal(true) });


const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a #rrggbb hex value.");
export const DEFAULT_HEADER_COLOR = "#783030";
export const DEFAULT_HEADER_OPACITY = 34;
export const DEFAULT_HEADER_BLUR = 0;
const headerOpacity = z.number().min(0).max(100);
const headerBlur = z.number().min(0).max(40);
const headerColorShape = z.object({
  color: hexColor.nullable(),
  opacity: headerOpacity.optional(),
  blur: headerBlur.optional(),
});
const headerColorResponse = z.object({
  color: hexColor.nullable(),
  opacity: headerOpacity,
  blur: headerBlur,
});

function validHeaderOpacity(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100
    ? v
    : DEFAULT_HEADER_OPACITY;
}
function validHeaderBlur(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 40
    ? v
    : DEFAULT_HEADER_BLUR;
}


export const DEFAULT_SHELL_COLOR = "#ffffff";
export const DEFAULT_SHELL_OPACITY = 77;
export const DEFAULT_SHELL_BLUR = 0;
const shellStyleShape = z.object({
  color: hexColor.nullable(),
  opacity: headerOpacity.optional(),
  blur: headerBlur.optional(),
});
const shellStyleResponse = z.object({
  color: hexColor.nullable(),
  opacity: headerOpacity,
  blur: headerBlur,
});

function validShellOpacity(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100
    ? v
    : DEFAULT_SHELL_OPACITY;
}
function validShellBlur(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 40
    ? v
    : DEFAULT_SHELL_BLUR;
}


export const DEFAULT_TABLE_COLOR = "#fffbfb";
export const DEFAULT_TABLE_OPACITY = 77;
export const DEFAULT_TABLE_BLUR = 7;
const tableStyleShape = z.object({
  color: hexColor.nullable(),
  opacity: headerOpacity.optional(),
  blur: headerBlur.optional(),
});
const tableStyleResponse = z.object({
  color: hexColor.nullable(),
  opacity: headerOpacity,
  blur: headerBlur,
});

function validTableOpacity(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100
    ? v
    : DEFAULT_TABLE_OPACITY;
}
function validTableBlur(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 40
    ? v
    : DEFAULT_TABLE_BLUR;
}

const LEGACY_HEADER_PAGES = ["home", "portfolio", "transactions", "settings", "desktop"] as const;


const purchaseUnitKind = z.enum(["lot", "shares"]);
const purchaseUnitShape = z.object({
  unit: purchaseUnitKind,
  lotSize: z.number().int().min(1).max(1_000_000_000),
});
const purchaseUnitResponse = z.object({
  unit: purchaseUnitKind,
  lotSize: z.number().int().positive(),
});
const DEFAULT_PURCHASE_UNIT: z.infer<typeof purchaseUnitResponse> = {
  unit: "lot",
  lotSize: 100,
};

function validLotSize(v: unknown): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 1_000_000_000
    ? v
    : null;
}

export interface BenchmarkDef {
  id: string;
  name: string;
  region: string;
  yahoo: string;
  tv: string;
}

export const BENCHMARKS: BenchmarkDef[] = [
  { id: "ihsg", name: "IHSG", region: "Indonesia", yahoo: "^JKSE", tv: "IDX:COMPOSITE" },
  { id: "spx", name: "S&P 500", region: "United States", yahoo: "^GSPC", tv: "SP:SPX" },
  { id: "ndx", name: "Nasdaq 100", region: "United States", yahoo: "^IXIC", tv: "NASDAQ:NDX" },
  { id: "dji", name: "Dow Jones", region: "United States", yahoo: "^DJI", tv: "DJ:DJI" },
  { id: "n225", name: "Nikkei 225", region: "Japan", yahoo: "^N225", tv: "TVC:NI225" },
  { id: "hsi", name: "Hang Seng", region: "Hong Kong", yahoo: "^HSI", tv: "TVC:HSI" },
  { id: "ftse", name: "FTSE 100", region: "United Kingdom", yahoo: "^FTSE", tv: "TVC:UKX" },
  { id: "sti", name: "STI", region: "Singapore", yahoo: "^STI", tv: "SGX:STI" },
  { id: "dax", name: "DAX", region: "Germany", yahoo: "^GDAXI", tv: "XETR:DAX" },
];

const benchmarkId = z.enum(["none", "ihsg", "spx", "ndx", "dji", "n225", "hsi", "ftse", "sti", "dax"]);
const benchmarkResponse = z.object({ id: benchmarkId });
const benchmarkHistoryResponse = z.object({
  id: benchmarkId,
  points: z.array(z.object({ d: z.string(), c: z.number() })),
  fetchedAt: z.number(),
});
export const DEFAULT_BENCHMARK_ID: z.infer<typeof benchmarkId> = "ihsg";
const BENCHMARK_HISTORY_TTL_MS = 15 * 60 * 1000;

type DbForBenchmark = ReturnType<Ctx["db"]>;

async function readBenchmarkId(db: DbForBenchmark): Promise<z.infer<typeof benchmarkId>> {
  const rows = await db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, "benchmark"));
  try {
    const parsed = JSON.parse(rows[0]?.value || "{}") as Record<string, unknown>;
    const id = benchmarkId.safeParse(parsed["id"]);
    if (id.success) return id.data;
  } catch (e) {
  }
  return DEFAULT_BENCHMARK_ID;
}

function yahooDayKey(tsSeconds: number, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(tsSeconds * 1000));
    const y = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return new Date(tsSeconds * 1000).toISOString().slice(0, 10);
  }
}

interface BenchmarkCache {
  fetchedAt: number;
  points: { d: string; c: number }[];
}

async function loadBenchmarkHistory(
  ctx: Ctx,
  def: BenchmarkDef,
  opts: { cacheOnly?: boolean } = {},
): Promise<BenchmarkCache> {
  const db = ctx.db<typeof schema>();
  const key = `benchmark_history_${def.id}`;
  let cached: BenchmarkCache | null = null;
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.key, key));
  try {
    const parsed = JSON.parse(rows[0]?.value || "") as BenchmarkCache;
    if (typeof parsed.fetchedAt === "number" && Array.isArray(parsed.points)) {
      cached = parsed;
    }
  } catch (e) {
  }
  if (opts.cacheOnly) return cached ?? { fetchedAt: 0, points: [] };
  if (cached && Date.now() - cached.fetchedAt < BENCHMARK_HISTORY_TTL_MS) return cached;
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(def.yahoo)}?range=10y&interval=1d`;
    const res = await fetchWithTimeout(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`Yahoo Finance returned ${res.status}`);
    const json = (await res.json()) as {
      chart?: {
        result?: {
          meta?: { exchangeTimezoneName?: string };
          timestamp?: number[];
          indicators?: { quote?: { close?: (number | null)[] }[] };
        }[];
      };
    };
    const result = json.chart?.result?.[0];
    const tz = result?.meta?.exchangeTimezoneName || "UTC";
    const stamps = result?.timestamp ?? [];
    const closes = result?.indicators?.quote?.[0]?.close ?? [];
    const byDate = new Map<string, number>();
    for (let i = 0; i < stamps.length; i++) {
      const ts = stamps[i];
      const c = closes[i];
      if (ts === undefined || c === null || c === undefined || !Number.isFinite(c)) continue;
      byDate.set(yahooDayKey(ts, tz), c);
    }
    const points = [...byDate.entries()]
      .map(([d, c]) => ({ d, c }))
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    if (!points.length) throw new Error("Yahoo Finance returned no index history.");
    const fresh: BenchmarkCache = { fetchedAt: Date.now(), points };
    const value = JSON.stringify(fresh);
    await db
      .insert(schema.settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
    return fresh;
  } catch {
    if (cached) return cached;
    return { fetchedAt: 0, points: [] };
  }
}

const PRICE_HISTORY_TTL_MS = 12 * 60 * 60 * 1000;

const PRICE_HISTORY_MIN_DATE = "2020-01-01";

interface PriceHistoryCache {
  fetchedAt: number;
  points: { d: string; c: number }[];
}

function downsamplePriceHistory(
  points: { d: string; c: number }[],
  nowMs: number,
): { d: string; c: number }[] {
  const cutMs = nowMs - 400 * 86400000;
  const out: { d: string; c: number }[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!p || p.d < PRICE_HISTORY_MIN_DATE) continue;
    const ms = new Date(`${p.d}T00:00:00Z`).getTime();
    if (ms >= cutMs) {
      out.push(p);
      continue;
    }
    const next = points[i + 1];
    if (!next) {
      out.push(p);
      continue;
    }
    const nextMs = new Date(`${next.d}T00:00:00Z`).getTime();
    const sameWeek = Math.floor(ms / (7 * 86400000)) === Math.floor(nextMs / (7 * 86400000));
    if (!sameWeek || nextMs >= cutMs) out.push(p);
  }
  return out;
}

async function fetchYahooDaily(
  symbol: string,
  query: string,
): Promise<{ d: string; c: number }[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`;
  const res = await fetchWithTimeout(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`Yahoo Finance returned ${res.status}`);
  const json = (await res.json()) as {
    chart?: {
      result?: {
        meta?: { exchangeTimezoneName?: string };
        timestamp?: number[];
        indicators?: { quote?: { close?: (number | null)[] }[] };
      }[];
    };
  };
  const result = json.chart?.result?.[0];
  const tz = result?.meta?.exchangeTimezoneName || "UTC";
  const stamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const byDate = new Map<string, number>();
  for (let i = 0; i < stamps.length; i++) {
    const ts = stamps[i];
    const c = closes[i];
    if (ts === undefined || c === null || c === undefined || !Number.isFinite(c)) continue;
    byDate.set(yahooDayKey(ts, tz), c);
  }
  return [...byDate.entries()]
    .map(([d, c]) => ({ d, c }))
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}

async function loadPriceHistory(
  ctx: Ctx,
  symbol: string,
  opts: { cacheOnly?: boolean } = {},
): Promise<PriceHistoryCache> {
  const db = ctx.db<typeof schema>();
  const key = `price_history_${symbol}`;
  let cached: PriceHistoryCache | null = null;
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.key, key));
  try {
    const parsed = JSON.parse(rows[0]?.value || "") as PriceHistoryCache;
    if (typeof parsed.fetchedAt === "number" && Array.isArray(parsed.points)) {
      cached = parsed;
    }
  } catch (e) {
  }
  if (opts.cacheOnly) return cached ?? { fetchedAt: 0, points: [] };
  if (cached && Date.now() - cached.fetchedAt < PRICE_HISTORY_TTL_MS) return cached;
  try {
    let fetched: { d: string; c: number }[];
    const lastPoint = cached?.points[cached.points.length - 1];
    if (cached && lastPoint) {
      const fromSec = Math.floor(new Date(`${lastPoint.d}T00:00:00Z`).getTime() / 1000) - 14 * 86400;
      const toSec = Math.floor(Date.now() / 1000) + 86400;
      fetched = await fetchYahooDaily(symbol, `interval=1d&period1=${fromSec}&period2=${toSec}`);
    } else {
      fetched = await fetchYahooDaily(symbol, "range=10y&interval=1d");
    }
    if (!fetched.length && !cached) throw new Error("Yahoo Finance returned no price history.");
    const merged = new Map<string, number>();
    for (const p of cached?.points ?? []) merged.set(p.d, p.c);
    for (const p of fetched) merged.set(p.d, p.c);
    const all = [...merged.entries()]
      .map(([d, c]) => ({ d, c }))
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    const fresh: PriceHistoryCache = {
      fetchedAt: Date.now(),
      points: downsamplePriceHistory(all, Date.now()),
    };
    const value = JSON.stringify(fresh);
    await db
      .insert(schema.settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
    return fresh;
  } catch {
    if (cached) return cached;
    return { fetchedAt: 0, points: [] };
  }
}

async function loadPriceHistories(
  ctx: Ctx,
  symbols: string[],
  opts: { cacheOnly?: boolean } = {},
): Promise<Map<string, { d: string; c: number }[]>> {
  const out = new Map<string, { d: string; c: number }[]>();
  const queue = [...symbols];
  const workers = Array.from({ length: Math.max(1, Math.min(8, queue.length)) }, async () => {
    for (;;) {
      const sym = queue.shift();
      if (sym === undefined) return;
      const hist = await loadPriceHistory(ctx, sym, opts);
      out.set(sym, hist.points);
    }
  });
  await Promise.all(workers);
  return out;
}

function isDerivativeTickerName(ticker: string): boolean {
  const u = ticker.toUpperCase();
  return u.endsWith("-W") || u.endsWith("-R");
}

interface DailyCheckpointPosition {
  sym: string;
  qty: number;
  cost: number;
  fx: number;
  deriv: boolean;
}

interface DailyCheckpoint {
  d: string;
  cash: number;
  realized: number;
  deposits: number;
  buyCost: number;
  positions: DailyCheckpointPosition[];
}

interface DailyMeta {
  computedAt: number;
  revision: number;

  partial: boolean;


  stamp?: string;

  through?: string;
}

function dailyMetaKey(profile: string): string {
  return `portfolio_daily_meta_${profile}`;
}

async function readDailyMeta(db: DbForBenchmark, profile: string): Promise<DailyMeta | null> {
  const rows = await db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, dailyMetaKey(profile)));
  try {
    const parsed = JSON.parse(rows[0]?.value || "") as {
      computedAt?: unknown;
      revision?: unknown;
      partial?: unknown;
      stamp?: unknown;
      through?: unknown;
    };
    if (typeof parsed.computedAt === "number" && typeof parsed.revision === "number") {
      return {
        computedAt: parsed.computedAt,
        revision: parsed.revision,
        partial: parsed.partial === true,
        stamp: typeof parsed.stamp === "string" ? parsed.stamp : undefined,
        through: typeof parsed.through === "string" ? parsed.through : undefined,
      };
    }
  } catch {

  }
  return null;
}


function previousDayKey(): string {
  const todayMs = new Date(`${localDateKey()}T00:00:00Z`).getTime();
  return new Date(todayMs - 86400000).toISOString().slice(0, 10);
}


function dailyStamp(st: LoadedState): string {
  const s = JSON.stringify([
    st.trades,
    st.baseCurrency,
    st.buyFeePct,
    st.sellFeePct,
    st.positionStatus,
  ]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${st.trades.length}:${(h >>> 0).toString(36)}`;
}


function dailyMetaUsable(meta: DailyMeta | null): meta is DailyMeta {
  return meta !== null && meta.revision >= 0;
}


function dailyMetaFresh(meta: DailyMeta | null, st: LoadedState): boolean {
  return (
    dailyMetaUsable(meta) &&
    !meta.partial &&
    meta.stamp === dailyStamp(st) &&
    meta.through === previousDayKey()
  );
}

async function readDailyRows(db: DbForBenchmark, profile: string) {
  const rows = await db
    .select()
    .from(schema.portfolioDaily)
    .where(eq(schema.portfolioDaily.profile, profile));
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return rows;
}

async function computePortfolioDaily(
  ctx: Ctx,
  st: LoadedState,
  opts: { cacheOnly?: boolean } = {},
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const baseRate = st.fxToIDR[st.baseCurrency] || 1;
  const full = engineOf(st);

  const symbols = new Set<string>();
  for (const t of st.trades) {
    if (!t.mic) continue;
    for (const tk of [t.ticker, t.destTicker]) {
      if (tk && !isDerivativeTickerName(tk)) symbols.add(full.getYahooSymbol(tk, t.mic));
    }
  }
  const histories = await loadPriceHistories(ctx, [...symbols], { cacheOnly: opts.cacheOnly === true });

  const buyCostByDate: { d: string; cum: number }[] = [];
  {
    let cum = 0;
    const buys = st.trades
      .filter((t) => t.action === "BUY" && t.qty != null && t.price != null)
      .slice()
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
    for (const t of buys) {
      cum += ((t.qty ?? 0) * (t.price ?? 0) * (t.fxToIDR || 1)) / baseRate;
      buyCostByDate.push({ d: t.date, cum });
    }
  }
  const buyCostAt = (d: string): number => {
    let v = 0;
    for (const e of buyCostByDate) {
      if (e.d <= d) v = e.cum;
      else break;
    }
    return v;
  };

  const dates = [...new Set(st.trades.map((t) => t.date))].sort();
  const checkpoints: DailyCheckpoint[] = [];
  for (const d of dates) {
    const upto = st.trades.filter((t) => t.date <= d);
    const sub = createEngine({
      trades: upto,
      prices: st.prices,
      fxToIDR: st.fxToIDR,
      baseCurrency: st.baseCurrency,
      buyFeePct: st.buyFeePct,
      sellFeePct: st.sellFeePct,
      positionStatus: st.positionStatus,
      refTable: st.refTable,
    });
    const positions: DailyCheckpointPosition[] = [];
    for (const p of Object.values(sub.calculatePositions())) {
      if (!(p.qty > QTY_EPS || p.shortQty > QTY_EPS)) continue;
      positions.push({
        sym: full.getYahooSymbol(p.ticker, p.mic),
        qty: p.qty - p.shortQty,
        cost: p.totalBuyCostBase - p.shortProceedsBase,
        fx: full.fxRate(p.currency),
        deriv: isDerivativeTickerName(p.ticker),
      });
    }
    checkpoints.push({
      d,
      cash: sub.calculateCashBalanceIDR() / baseRate,
      realized: sub.realizedTotal(),
      deposits: sub.grossDepositsIDR() / baseRate,
      buyCost: buyCostAt(d),
      positions,
    });
  }

  const firstDate = dates[0];
  if (!firstDate || !checkpoints.length) return;
  const startMs = new Date(`${firstDate}T00:00:00Z`).getTime();


  const endKey = previousDayKey();
  const endMs = new Date(`${endKey}T00:00:00Z`).getTime();
  const ptr = new Map<string, number>();
  const lastClose = new Map<string, number>();
  const now = Date.now();
  const inserts: BatchItem<"sqlite">[] = [];
  let ci = 0;
  for (let ms = startMs; ms <= endMs; ms += 86400000) {
    const d = new Date(ms).toISOString().slice(0, 10);
    while (ci + 1 < checkpoints.length && (checkpoints[ci + 1]?.d ?? "") <= d) ci++;
    const cp = checkpoints[ci];
    if (!cp) continue;
    let mv = 0;
    let costTotal = 0;
    for (const p of cp.positions) {
      costTotal += p.cost;
      if (p.deriv) {
        mv += p.cost;
        continue;
      }
      const pts = histories.get(p.sym);
      let close: number | undefined;
      if (pts && pts.length) {
        let i = ptr.get(p.sym) ?? 0;
        while (i < pts.length) {
          const pt = pts[i];
          if (!pt || pt.d > d) break;
          lastClose.set(p.sym, pt.c);
          i++;
        }
        ptr.set(p.sym, i);
        close = lastClose.get(p.sym);
      }
      mv += close === undefined ? p.cost : p.qty * close * p.fx;
    }
    inserts.push(
      db.insert(schema.portfolioDaily).values({
        profile: st.profile,
        date: d,
        value: cp.cash + mv,
        realized: cp.realized,
        unrealized: mv - costTotal,
        deposits: cp.deposits,
        buyCost: cp.buyCost,
        computedAt: now,
      }),
    );
  }
  const metaKey = dailyMetaKey(st.profile);
  const upsertMeta = (m: DailyMeta) => {
    const value = JSON.stringify(m);
    return db
      .insert(schema.settings)
      .values({ key: metaKey, value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  };


  await db.batch([upsertMeta({ computedAt: 0, revision: -1, partial: false })]);

  const stmts: BatchItem<"sqlite">[] = [
    db.delete(schema.portfolioDaily).where(eq(schema.portfolioDaily.profile, st.profile)),
    ...inserts,
  ];
  for (const chunk of chunked(stmts, PERSIST_CHUNK)) {
    const [first, ...rest] = chunk;
    if (first) await db.batch([first, ...rest]);
  }

  await db.batch([
    upsertMeta({
      computedAt: now,
      revision: st.revision,
      partial: opts.cacheOnly === true,
      stamp: dailyStamp(st),
      through: endKey,
    }),
  ]);
}

const portfolioSeriesResponse = z.object({
  points: z.array(
    z.object({
      d: z.string(),
      value: z.number(),
      realized: z.number(),
      unrealized: z.number(),
      deposits: z.number(),
      buyCost: z.number(),
    }),
  ),
  computedAt: z.number(),
});


const backgroundChoice = z.enum(["doodle", "ashfall", "snowfall", "custom"]);
const backgroundSize = z.enum(["auto", "cover", "contain", "stretch", "tile", "center", "fit"]);
const backgroundResponse = z.object({
  choice: backgroundChoice,
  backgroundSize: backgroundSize,
  customUrl: z.string().nullable(),
});
const backgroundSizeSaveShape = z.object({
  size: backgroundSize,
});
const backgroundSaveShape = z.object({
  choice: backgroundChoice,
});

type DbForBackground = ReturnType<Ctx["db"]>;

interface StoredBackground {
  choice: z.infer<typeof backgroundChoice>;
  size: z.infer<typeof backgroundSize>;
  blobKey: string | null;
  contentType: string | null;
}

const CUSTOM_BG_BLOB_KEY = "backgrounds/custom-image";
const CUSTOM_BG_MAX_BYTES = 5 * 1024 * 1024;
const CUSTOM_BG_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const DEFAULT_BACKGROUND: StoredBackground = {
  choice: "ashfall",
  size: "tile",
  blobKey: null,
  contentType: null,
};

function blobKeyFromLibraryValue(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const pick = (v: unknown): string | null => {
      if (v && typeof v === "object") {
        const rec = v as Record<string, unknown>;
        if (typeof rec["blobKey"] === "string" && rec["blobKey"]) return rec["blobKey"];
        if (typeof rec["key"] === "string" && rec["key"]) return rec["key"];
      }
      return null;
    };
    if (Array.isArray(parsed)) {
      for (let i = parsed.length - 1; i >= 0; i--) {
        const found = pick(parsed[i]);
        if (found) return found;
      }
      return null;
    }
    return pick(parsed);
  } catch {
    return null;
  }
}

function allLibraryBlobKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    const keys: string[] = [];
    const collect = (v: unknown): void => {
      if (Array.isArray(v)) {
        for (const item of v) collect(item);
        return;
      }
      if (v && typeof v === "object") {
        const rec = v as Record<string, unknown>;
        if (typeof rec["blobKey"] === "string" && rec["blobKey"]) keys.push(rec["blobKey"]);
        else if (typeof rec["key"] === "string" && rec["key"]) keys.push(rec["key"]);
      }
    };
    collect(parsed);
    return keys;
  } catch {
    return [];
  }
}

async function readStoredBackground(db: DbForBackground): Promise<StoredBackground> {
  const rows = await db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, "app_background"));
  let out: StoredBackground = { ...DEFAULT_BACKGROUND };
  try {
    const parsed = JSON.parse(rows[0]?.value || "{}") as Record<string, unknown>;
    const choice = backgroundChoice.safeParse(parsed["choice"]);
    const size = backgroundSize.safeParse(parsed["size"]);
    out = {
      choice: choice.success ? choice.data : DEFAULT_BACKGROUND.choice,
      size: size.success ? size.data : DEFAULT_BACKGROUND.size,
      blobKey:
        typeof parsed["blobKey"] === "string" && parsed["blobKey"]
          ? parsed["blobKey"]
          : null,
      contentType:
        typeof parsed["contentType"] === "string" && parsed["contentType"]
          ? parsed["contentType"]
          : null,
    };
  } catch {
    out = { ...DEFAULT_BACKGROUND };
  }
  if (!out.blobKey) {


    const legacy = await db
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.key, "app_background_library"));
    const legacyKey = blobKeyFromLibraryValue(legacy[0]?.value);
    if (legacyKey) out = { ...out, blobKey: legacyKey };
  }
  return out;
}

async function writeStoredBackground(
  db: DbForBackground,
  next: StoredBackground,
): Promise<void> {
  const value = JSON.stringify({
    choice: next.choice,
    size: next.size,
    blobKey: next.blobKey,
    contentType: next.contentType,
  });
  await db
    .insert(schema.settings)
    .values({ key: "app_background", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

async function writeBackgroundChoice(
  db: DbForBackground,
  choice: z.infer<typeof backgroundChoice>,
  size?: z.infer<typeof backgroundSize>,
): Promise<void> {
  const stored = await readStoredBackground(db);
  await writeStoredBackground(db, {
    ...stored,
    choice,
    size: size === undefined ? stored.size : size,
  });
}

function decodeBase64(data: string): Uint8Array {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}


interface LoadedState {
  profile: string;
  trades: Trade[];
  prices: Record<string, PriceEntry>;
  positionStatus: Record<string, string>;
  revision: number;
  nextSeq: number;
  baseCurrency: string;
  buyFeePct: number;
  sellFeePct: number;
  fxToIDR: Record<string, number>;
  fxMeta: Record<string, string>;
  refTable: RefRow[];
  orig?: OrigSnapshot;
}

interface OrigSnapshot {
  trades: Map<string, string>;
  prices: Map<string, string>;
}

function snapshotOrig(st: { trades: Trade[]; prices: Record<string, PriceEntry> }): OrigSnapshot {
  return {
    trades: new Map(st.trades.map((t) => [t.id, JSON.stringify(t)])),
    prices: new Map(Object.entries(st.prices).map(([k, v]) => [k, JSON.stringify(v)])),
  };
}

type Db = ReturnType<Ctx["db"]>;

async function getActiveProfile(db: Db): Promise<string> {
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.key, "active_profile"));
  return rows[0]?.value || "";
}

async function loadRefTable(db: Db): Promise<RefRow[]> {
  const rows = await db.select().from(schema.refTable);
  return rows.map((r) => ({
    country: r.country ?? "",
    country_code: r.countryCode ?? "",
    exchange: r.exchange ?? "",
    mic: r.mic,
    suffix_yahoo: r.suffixYahoo ?? "",
    prefix_tradingview: r.prefixTradingview ?? "",
    currency: r.currency ?? "",
    currency_symbol: r.currencySymbol ?? "",
  }));
}

async function loadState(ctx: Ctx, profileArg?: string): Promise<LoadedState | null> {
  const db = ctx.db<typeof schema>();
  const profile = profileArg || (await getActiveProfile(db));
  if (!profile) return null;
  const profRows = await db.select().from(schema.profiles).where(eq(schema.profiles.name, profile));
  if (!profRows[0]) return null;

  const metaRows = await db.select().from(schema.profileMeta).where(eq(schema.profileMeta.profile, profile));
  const meta: Record<string, string> = {};
  metaRows.forEach((r) => {
    meta[r.key] = r.value;
  });
  let fx: { rates?: Record<string, number>; meta?: Record<string, string> } = {};
  try {
    fx = JSON.parse(meta["fx"] || "{}") as typeof fx;
  } catch {
    fx = {};
  }

  const tradeRows = await db
    .select()
    .from(schema.trades)
    .where(eq(schema.trades.profile, profile));
  const trades: Trade[] = tradeRows.map((r) => {
    const t: Trade = { id: r.id, seq: r.seq, date: r.date, action: r.action };
    if (r.ticker != null) t.ticker = r.ticker;
    if (r.mic != null) t.mic = r.mic;
    if (r.subAction != null) t.subAction = r.subAction;
    if (r.destTicker != null) t.destTicker = r.destTicker;
    if (r.qty != null) t.qty = r.qty;
    if (r.price != null) t.price = r.price;
    if (r.feePct != null) t.feePct = r.feePct;
    if (r.currency != null) t.currency = r.currency;
    if (r.amount != null) t.amount = r.amount;
    t.fxToIDR = r.fxToIDR;
    if (r.label != null) t.label = r.label;
    if (r.linkedExerciseId != null) t.linkedExerciseId = r.linkedExerciseId;
    if (r.consolidatedInto != null) t.consolidatedInto = r.consolidatedInto;
    if (r.mergedFrom != null) {
      try {
        t.mergedFrom = JSON.parse(r.mergedFrom) as string[];
      } catch {
        t.mergedFrom = undefined;
      }
    }
    if (r.isSplit) t.isSplit = true;
    if (r.splitFrom != null) t.splitFrom = r.splitFrom;
    if (r.splitRatio != null) t.splitRatio = r.splitRatio;
    if (r.splitDate != null) t.splitDate = r.splitDate;
    if (r.splitRole != null) t.splitRole = r.splitRole;
    if (r.noCash) t.noCash = true;
    return t;
  });
  trades.sort((a, b) => a.seq - b.seq);

  const priceRows = await db.select().from(schema.priceCache).where(eq(schema.priceCache.profile, profile));
  const prices: Record<string, PriceEntry> = {};
  priceRows.forEach((r) => {
    const e: PriceEntry = {};
    if (r.price != null) e.price = r.price;
    if (r.prevClose != null) e.prevClose = r.prevClose;
    if (r.currency != null) e.currency = r.currency;
    if (r.companyName != null) e.companyName = r.companyName;
    if (r.priceDate != null) e.priceDate = r.priceDate;
    if (r.ts != null) e.timestamp = r.ts;
    if (r.source != null) e.source = r.source;
    prices[r.symbol] = e;
  });

  const statusRows = await db
    .select()
    .from(schema.positionStatus)
    .where(eq(schema.positionStatus.profile, profile));
  const positionStatus: Record<string, string> = {};
  statusRows.forEach((r) => {
    if (r.status === "SUSPENDED" || r.status === "DELISTED") {
      positionStatus[`${r.ticker}|${r.mic}`] = r.status;
    }
  });

  return {
    profile,
    trades,
    prices,
    orig: snapshotOrig({ trades, prices }),
    positionStatus,
    revision: Number.parseInt(meta["revision"] || "0", 10) || 0,
    nextSeq: Number.parseInt(meta["next_seq"] || "1", 10) || 1,
    baseCurrency: meta["base_currency"] || "IDR",
    buyFeePct: Number.parseFloat(meta["buy_fee_pct"] || "0.15") || 0,
    sellFeePct: Number.parseFloat(meta["sell_fee_pct"] || "0.25") || 0,
    fxToIDR: fx.rates || {},
    fxMeta: fx.meta || {},
    refTable: await loadRefTable(db),
  };
}


async function loadLogoMap(ctx: Ctx): Promise<Record<string, string | null>> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.logoCache);
  const out: Record<string, string | null> = {};
  for (const r of rows) {
    out[r.symbol] =
      r.status === "ok" && r.blobKey ? await ctx.blobs.getUrl(r.blobKey) : null;
  }
  return out;
}

function engineOf(st: LoadedState) {
  const es: EngineState = {
    trades: st.trades,
    prices: st.prices,
    fxToIDR: st.fxToIDR,
    baseCurrency: st.baseCurrency,
    buyFeePct: st.buyFeePct,
    sellFeePct: st.sellFeePct,
    positionStatus: st.positionStatus,
    refTable: st.refTable,
  };
  return createEngine(es);
}

function tradeToRow(profile: string, t: Trade) {
  return {
    profile,
    id: t.id,
    seq: t.seq,
    date: t.date,
    ticker: t.ticker ?? null,
    mic: t.mic ?? null,
    action: t.action,
    subAction: t.subAction ?? null,
    destTicker: t.destTicker ?? null,
    qty: t.qty ?? null,
    price: t.price ?? null,
    feePct: t.feePct ?? null,
    currency: t.currency ?? null,
    amount: t.amount ?? null,
    fxToIDR: typeof t.fxToIDR === "number" && t.fxToIDR > 0 ? t.fxToIDR : 1,
    label: t.label ?? null,
    linkedExerciseId: t.linkedExerciseId ?? null,
    consolidatedInto: t.consolidatedInto ?? null,
    mergedFrom: t.mergedFrom ? JSON.stringify(t.mergedFrom) : null,
    isSplit: t.isSplit ? 1 : 0,
    splitFrom: t.splitFrom ?? null,
    splitRatio: t.splitRatio ?? null,
    splitDate: t.splitDate ?? null,
    splitRole: t.splitRole ?? null,
    noCash: t.noCash ? 1 : 0,
  };
}

function priceToRow(profile: string, symbol: string, e: PriceEntry) {
  return {
    profile,
    symbol,
    price: e.price ?? null,
    prevClose: e.prevClose ?? null,
    currency: e.currency ?? null,
    companyName: e.companyName ?? null,
    priceDate: e.priceDate ?? null,
    ts: e.timestamp ?? null,
    source: e.source ?? null,
  };
}

function chunked<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

async function persistState(ctx: Ctx, st: LoadedState): Promise<number> {
  const db = ctx.db<typeof schema>();
  const profile = st.profile;
  const newRevision = st.revision + 1;
  const deletes: BatchItem<"sqlite">[] = [];
  const inserts: BatchItem<"sqlite">[] = [];
  const orig = st.orig;

  if (!orig) {
    deletes.push(db.delete(schema.trades).where(eq(schema.trades.profile, profile)));
    deletes.push(db.delete(schema.priceCache).where(eq(schema.priceCache.profile, profile)));
    for (const t of st.trades) inserts.push(db.insert(schema.trades).values(tradeToRow(profile, t)));
    for (const [symbol, e] of Object.entries(st.prices)) {
      inserts.push(db.insert(schema.priceCache).values(priceToRow(profile, symbol, e)));
    }
  } else {
    const cur = new Map(st.trades.map((t) => [t.id, t]));
    const removed = [...orig.trades.keys()].filter((id) => !cur.has(id));
    const changed = st.trades.filter((t) => orig.trades.get(t.id) !== JSON.stringify(t));
    const delIds = [...removed, ...changed.filter((t) => orig.trades.has(t.id)).map((t) => t.id)];
    for (const ids of chunked(delIds, 400)) {
      deletes.push(db.delete(schema.trades).where(and(eq(schema.trades.profile, profile), inArray(schema.trades.id, ids))));
    }
    for (const t of changed) inserts.push(db.insert(schema.trades).values(tradeToRow(profile, t)));

    const priceRemoved = [...orig.prices.keys()].filter((k) => !(k in st.prices));
    const priceChanged = Object.entries(st.prices).filter(([k, v]) => orig.prices.get(k) !== JSON.stringify(v));
    const priceDel = [...priceRemoved, ...priceChanged.filter(([k]) => orig.prices.has(k)).map(([k]) => k)];
    for (const syms of chunked(priceDel, 400)) {
      deletes.push(
        db.delete(schema.priceCache).where(and(eq(schema.priceCache.profile, profile), inArray(schema.priceCache.symbol, syms))),
      );
    }
    for (const [symbol, e] of priceChanged) inserts.push(db.insert(schema.priceCache).values(priceToRow(profile, symbol, e)));
  }

  deletes.push(db.delete(schema.positionStatus).where(eq(schema.positionStatus.profile, profile)));
  for (const [key, status] of Object.entries(st.positionStatus)) {
    const [ticker = "", mic = ""] = key.split("|");
    inserts.push(db.insert(schema.positionStatus).values({ profile, ticker, mic, status }));
  }
  const metaValues: Record<string, string> = {
    revision: String(newRevision),
    next_seq: String(st.nextSeq),
    base_currency: st.baseCurrency,
    buy_fee_pct: String(st.buyFeePct),
    sell_fee_pct: String(st.sellFeePct),
    fx: JSON.stringify({ rates: st.fxToIDR, meta: st.fxMeta }),
  };


  const metaInserts: BatchItem<"sqlite">[] = [];
  for (const [key, value] of Object.entries(metaValues)) {
    metaInserts.push(
      db
        .insert(schema.profileMeta)
        .values({ profile, key, value })
        .onConflictDoUpdate({ target: [schema.profileMeta.profile, schema.profileMeta.key], set: { value } }),
    );
  }


  await claimRevision(db, profile, st.revision, newRevision);


  const stmts = [...deletes, ...inserts, ...metaInserts];
  try {
    for (const chunk of chunked(stmts, PERSIST_CHUNK)) {
      const [first, ...rest] = chunk;
      if (first) await db.batch([first, ...rest]);
    }
  } catch (e) {

    await releaseRevision(db, profile, st.revision, newRevision);
    throw e;
  }
  st.revision = newRevision;
  st.orig = snapshotOrig(st);
  return newRevision;
}


const PERSIST_CHUNK = 400;

async function loadForMutation(
  ctx: Ctx,
  expectedRevision?: number,
  profile?: string,
): Promise<LoadedState> {
  const st = await loadState(ctx, profile);
  if (!st) {
    throw new Error(
      profile
        ? `Profile "${profile}" not found.`
        : "No journal yet. Create or import a profile first.",
    );
  }
  if (expectedRevision !== undefined && expectedRevision !== st.revision) {
    throw new Error(
      `This journal changed elsewhere (now revision ${st.revision}). Reload and try again.`,
    );
  }
  return st;
}

function cashGuardMsg(st: LoadedState, low: number, lowDate: string | null): string {
  const eng = engineOf(st);
  const baseRate = st.fxToIDR[st.baseCurrency] || 1;
  return (
    `Cash balance must not go negative: balance would be ${formatMoney(low / baseRate, eng.baseSymbol())}` +
    (lowDate ? ` on ${lowDate}` : "") +
    "."
  );
}


function commitGuard(st: LoadedState, trade: Trade): string | null {
  const candidate: LoadedState = { ...st, trades: [...st.trades, trade] };
  const eng = engineOf(candidate);
  if (trade.action === "SELL") {
    const held = eng.heldQtyBefore(trade);
    if ((trade.qty ?? 0) > held + QTY_EPS) {
      return `Cannot sell ${formatQty(trade.qty)} ${trade.ticker ?? ""}: only ${formatQty(held)} available as of ${trade.date}.`;
    }
    const later = eng.sellLaterShortInfo(trade);
    if (later) {
      return `Cannot sell ${formatQty(trade.qty)} ${trade.ticker ?? ""}: would create a short of ${formatQty(later.shortfall)} by ${later.date}.`;
    }
  }
  const { low, lowDate } = eng.cashRunningLowIDR();
  const base = engineOf(st).cashRunningLowIDR().low;
  if (cashGuardWorse(base, low)) return cashGuardMsg(candidate, low, lowDate);
  return null;
}

function nextTradeId(st: LoadedState): { seq: number; id: string } {
  const seq = st.nextSeq;
  st.nextSeq = seq + 1;
  return { seq, id: "TRX-" + pad5(seq) };
}


export const Actions = {
  installDemoProfile: defineAction({
    description:
      "Installs the Demo portfolio (306 trades, base currency USD, with its price cache and FX rates) as a new profile named \"Demo\". No-op when a Demo profile already exists. Activates Demo when no profile is active; never overrides an existing active profile and never touches any other profile's data; no live price or FX refresh is applied.",
    request: z.object({}),
    response: z.object({
      installed: z.boolean(),
      profile: z.string(),
      trades: z.number(),
      revision: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const activeBefore = await getActiveProfile(db);
      const existing = await db
        .select()
        .from(schema.profiles)
        .where(eq(schema.profiles.name, "Demo"));
      if (existing[0]) {
        if (!activeBefore) {
          await db
            .insert(schema.settings)
            .values({ key: "active_profile", value: "Demo" })
            .onConflictDoUpdate({ target: schema.settings.key, set: { value: "Demo" } });
        }
        const st = await loadState(ctx, "Demo");
        return {
          installed: false,
          profile: "Demo",
          trades: st?.trades.length ?? 0,
          revision: st?.revision ?? 0,
        };
      }
      const seed = demoSeedData as unknown as {
        profile: string;
        trades: Trade[];
        prices: Record<string, PriceEntry>;
        positionStatus: Record<string, string>;
        meta: {
          revision: number;
          nextSeq: number;
          baseCurrency: string;
          buyFeePct: number;
          sellFeePct: number;
          fx: { rates?: Record<string, number>; meta?: Record<string, string> };
        };
        refTable: RefRow[];
      };


      const stmts: BatchItem<"sqlite">[] = [];
      const refRows = await db.select().from(schema.refTable);
      if (refRows.length === 0) {
        for (const r of seed.refTable) {
          stmts.push(
            db.insert(schema.refTable).values({
              country: r.country,
              countryCode: r.country_code,
              exchange: r.exchange,
              mic: r.mic,
              suffixYahoo: r.suffix_yahoo,
              prefixTradingview: r.prefix_tradingview,
              currency: r.currency,
              currencySymbol: r.currency_symbol,
            }),
          );
        }
      }
      stmts.push(
        db.insert(schema.profiles).values({ name: seed.profile, createdAt: Date.now() }),
      );
      for (let i = 0; i < stmts.length; i += 400) {
        const chunk = stmts.slice(i, i + 400);
        const [first, ...rest] = chunk;
        if (first) await db.batch([first, ...rest]);
      }

      const st: LoadedState = {
        profile: seed.profile,
        trades: seed.trades,
        prices: seed.prices,
        positionStatus: seed.positionStatus,
        revision: seed.meta.revision - 1,
        nextSeq: seed.meta.nextSeq,
        baseCurrency: seed.meta.baseCurrency,
        buyFeePct: seed.meta.buyFeePct,
        sellFeePct: seed.meta.sellFeePct,
        fxToIDR: seed.meta.fx.rates || {},
        fxMeta: seed.meta.fx.meta || {},
        refTable: refRows.length > 0 ? await loadRefTable(db) : seed.refTable,
      };
      await persistState(ctx, st);
      if (!activeBefore) {
        await db
          .insert(schema.settings)
          .values({ key: "active_profile", value: seed.profile })
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: seed.profile } });
      }
      ctx.invalidateQueries();
      return {
        installed: true,
        profile: seed.profile,
        trades: seed.trades.length,
        revision: st.revision,
      };
    },
  }),

  getState: defineAction({
    description:
      "Returns the full journal state for the active profile: trades, price cache, FX rates, settings, position status, the exchange reference table, and the cached company-logo map (TradingView symbol → local blob URL, or null for a recorded miss) so cached logos render with no per-ticker round-trip.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const st = await loadState(ctx);
      const profRows = await db.select().from(schema.profiles);


      const profiles: z.infer<typeof profileSummarySchema>[] = [];
      for (const p of profRows) {
        const rows = await db
          .select({ date: schema.trades.date })
          .from(schema.trades)
          .where(eq(schema.trades.profile, p.name));
        let firstDate: string | null = null;
        let lastDate: string | null = null;
        for (const r of rows) {
          if (!firstDate || r.date < firstDate) firstDate = r.date;
          if (!lastDate || r.date > lastDate) lastDate = r.date;
        }
        const revRows = await db
          .select()
          .from(schema.profileMeta)
          .where(
            and(eq(schema.profileMeta.profile, p.name), eq(schema.profileMeta.key, "revision")),
          );
        const revRaw = revRows[0]?.value;
        const revNum = revRaw !== undefined ? Number(revRaw) : NaN;
        profiles.push({
          name: p.name,
          trades: rows.length,
          active: st?.profile === p.name,
          firstDate,
          lastDate,
          revision: Number.isFinite(revNum) ? revNum : null,
        });
      }
      if (!st) {
        return {
          seeded: false,
          profile: "",
          profiles,
          revision: 0,
          nextSeq: 1,
          baseCurrency: "IDR",
          buyFeePct: 0.15,
          sellFeePct: 0.25,
          fxToIDR: {},
          fxMeta: {},
          trades: [],
          prices: {},
          positionStatus: {},
          refTable: await loadRefTable(db),
          logos: {},
        };
      }
      return {
        seeded: true,
        profile: st.profile,
        profiles,
        revision: st.revision,
        nextSeq: st.nextSeq,
        baseCurrency: st.baseCurrency,
        buyFeePct: st.buyFeePct,
        sellFeePct: st.sellFeePct,
        fxToIDR: st.fxToIDR,
        fxMeta: st.fxMeta,
        trades: st.trades,
        prices: st.prices,
        positionStatus: st.positionStatus,
        refTable: st.refTable,
        logos: await loadLogoMap(ctx),
      };
    },
  }),

  addTrade: defineAction({
    description:
      "Adds one transaction (BUY/SELL, cash flow, dividend, fee, or a WARRANT/RIGHT grant, exercise, or expiry) with the original app's guards: oversell, later-short, insufficient cash, and the running cash-low check. By default it writes to the active profile and expectedRevision must match that journal's current revision; pass profile to write to a named profile instead (the active profile is left unchanged), in which case expectedRevision may be omitted and the entry is appended to that profile's current state.",
    request: z.object({
      expectedRevision: z.number().int().min(0).optional(),
      profile: z.string().trim().min(1).max(40).optional(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      action: z.enum(["BUY", "SELL", "DEPOSIT", "WITHDRAW", "FEE", "DIVIDEND", "WARRANT", "RIGHT"]),
      subAction: z.enum(["GRANT", "EXERCISE", "EXPIRED"]).optional(),
      ticker: z.string().trim().max(32).optional(),
      mic: z.string().trim().max(16).optional(),
      destTicker: z.string().trim().max(32).optional(),
      qty: z.number().positive().max(1e12).optional(),
      price: z.number().min(0).max(1e12).optional(),
      amount: z.number().positive().max(1e15).optional(),
      currency: z.string().trim().max(8).optional(),
      label: z.string().trim().max(200).optional(),
    }),
    response: z.object({
      ok: z.literal(true),
      revision: z.number(),
      ids: z.array(z.string()),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const st = await loadForMutation(ctx, args.expectedRevision, args.profile);
      const eng = engineOf(st);
      const date = args.date;
      const label = args.label || undefined;


      if ((args.action === "WARRANT" || args.action === "RIGHT") && args.subAction === "EXERCISE") {
        const sourceTicker = (args.ticker || "").toUpperCase();
        const destTicker = (args.destTicker || "").toUpperCase();
        const mic = args.mic || "";
        const qty = args.qty ?? 0;
        const exercisePrice = args.price ?? 0;
        if (!sourceTicker) throw new Error("Enter source ticker (e.g. BBCA-W).");
        if (!destTicker) throw new Error("Enter destination ticker (e.g. BBCA).");
        if (!mic) throw new Error("Select exchange.");
        if (!qty || qty <= 0) throw new Error("Qty must be > 0.");
        if (!exercisePrice || exercisePrice <= 0) throw new Error("Exercise price must be > 0.");

        const ccy = eng.currencyOf(mic);
        const fxSnap = st.fxToIDR[ccy] || 1;
        const costIDR = qty * exercisePrice * fxSnap;
        const balIDR = eng.calculateCashBalanceIDR();
        if (costIDR > balIDR + 0.01) {
          const baseRate = st.fxToIDR[st.baseCurrency] || 1;
          throw new Error(
            `Insufficient cash: need ${formatMoney(costIDR / baseRate, eng.baseSymbol())} for exercise.`,
          );
        }
        const heldQty = eng.heldQtyBefore({
          id: "__exercise__",
          ticker: sourceTicker,
          mic,
          date,
          seq: st.nextSeq,
        });
        if (qty > heldQty + 1e-7) {
          throw new Error(
            `Cannot exercise ${formatQty(qty)} ${sourceTicker}: only ${formatQty(heldQty)} held.`,
          );
        }
        const wo = nextTradeId(st);
        const buy = nextTradeId(st);
        const writeOff: Trade = {
          id: wo.id,
          seq: wo.seq,
          date,
          action: args.action,
          subAction: "EXERCISE",
          ticker: sourceTicker,
          destTicker,
          mic,
          qty,
          price: exercisePrice,
          fxToIDR: fxSnap,
          feePct: 0,
          label: label || `Exercised → ${destTicker}`,
          linkedExerciseId: buy.id,
        };
        const buyTrade: Trade = {
          id: buy.id,
          seq: buy.seq,
          date,
          action: "BUY",
          ticker: destTicker,
          mic,
          qty,
          price: exercisePrice,
          fxToIDR: fxSnap,
          feePct: 0,
          noCash: true,
          label: label || `Exercise from ${sourceTicker}`,
          linkedExerciseId: wo.id,
        };
        const candidate: LoadedState = { ...st, trades: [...st.trades, writeOff, buyTrade] };
        const lowCheck = engineOf(candidate).cashRunningLowIDR();
        if (cashGuardWorse(eng.cashRunningLowIDR().low, lowCheck.low)) {
          throw new Error(cashGuardMsg(candidate, lowCheck.low, lowCheck.lowDate));
        }
        st.trades.push(writeOff, buyTrade);
        const revision = await persistState(ctx, st);
        ctx.invalidateQueries();
        return {
          ok: true as const,
          revision,
          ids: [wo.id, buy.id],
          message: `${wo.id} ${args.action} EXERCISE: ${qty} ${sourceTicker} → ${destTicker} @ ${exercisePrice} (BUY ${buy.id}, no cash)`,
        };
      }


      if ((args.action === "WARRANT" || args.action === "RIGHT") && args.subAction === "GRANT") {
        const ticker = (args.ticker || "").toUpperCase();
        const mic = args.mic || "";
        const qty = args.qty ?? 0;
        if (!ticker) throw new Error("Enter ticker.");
        if (!mic) throw new Error("Select exchange.");
        if (!qty || qty <= 0) throw new Error("Qty must be > 0.");
        const ccy = eng.currencyOf(mic);
        const fxSnap = st.fxToIDR[ccy] || 1;
        const { seq, id } = nextTradeId(st);
        const trade: Trade = {
          id,
          seq,
          date,
          action: args.action,
          subAction: "GRANT",
          ticker,
          mic,
          qty,
          price: 0,
          feePct: 0,
          fxToIDR: fxSnap,
          label: label || (args.action === "WARRANT" ? "Free warrant bonus" : "Free right bonus"),
        };
        const err = commitGuard(st, trade);
        if (err) throw new Error(err);
        st.trades.push(trade);
        const revision = await persistState(ctx, st);
        ctx.invalidateQueries();
        return { ok: true as const, revision, ids: [id], message: `${id} ${args.action} GRANT: ${qty} ${ticker} @ 0` };
      }


      if ((args.action === "WARRANT" || args.action === "RIGHT") && args.subAction === "EXPIRED") {
        const ticker = (args.ticker || "").toUpperCase();
        const mic = args.mic || "";
        const qty = args.qty ?? 0;
        if (!ticker) throw new Error("Enter ticker.");
        if (!mic) throw new Error("Select exchange.");
        if (!qty || qty <= 0) throw new Error("Qty must be > 0.");
        const posBefore = eng.calculateTickerPosition(ticker, mic);
        const heldQty = posBefore ? posBefore.qty : 0;
        if (qty > heldQty + 1e-7) {
          throw new Error(`Cannot expire ${formatQty(qty)} ${ticker}: only ${formatQty(heldQty)} held.`);
        }
        const ccy = eng.currencyOf(mic);
        const fxSnap = st.fxToIDR[ccy] || 1;
        const { seq, id } = nextTradeId(st);
        const trade: Trade = {
          id,
          seq,
          date,
          action: args.action,
          subAction: "EXPIRED",
          ticker,
          mic,
          qty,
          price: 0,
          feePct: 0,
          fxToIDR: fxSnap,
        };
        if (label) trade.label = label;
        const err = commitGuard(st, trade);
        if (err) throw new Error(err);
        st.trades.push(trade);
        const revision = await persistState(ctx, st);
        ctx.invalidateQueries();
        return { ok: true as const, revision, ids: [id], message: `${id} ${args.action} EXPIRED: ${qty} ${ticker} (write-off)` };
      }


      if (
        args.action === "DEPOSIT" ||
        args.action === "WITHDRAW" ||
        args.action === "DIVIDEND" ||
        args.action === "FEE"
      ) {
        const ccy = args.currency || "";
        const amount = args.amount ?? 0;
        if (!ccy) throw new Error("Select a currency.");
        if (!amount || amount <= 0) throw new Error("Amount must be > 0.");
        const fxSnap = st.fxToIDR[ccy] || 1;
        if (args.action === "WITHDRAW") {
          const balIDR = eng.calculateCashBalanceIDR();
          if (amount * fxSnap > balIDR + 0.01) {
            const baseRate = st.fxToIDR[st.baseCurrency] || 1;
            throw new Error(
              `Insufficient cash: need ${formatMoney((amount * fxSnap) / baseRate, eng.baseSymbol())}, only ${formatMoney(balIDR / baseRate, eng.baseSymbol())} available.`,
            );
          }
        }
        if (args.action === "FEE") {
          const balIDR = eng.calculateCashBalanceIDR();
          if (amount * fxSnap > balIDR + 0.01) {
            const baseRate = st.fxToIDR[st.baseCurrency] || 1;
            throw new Error(
              `Insufficient cash for fee: need ${formatMoney((amount * fxSnap) / baseRate, eng.baseSymbol())}.`,
            );
          }
        }
        const { seq, id } = nextTradeId(st);
        const trade: Trade = { id, seq, date, action: args.action, currency: ccy, amount, fxToIDR: fxSnap };
        if (args.action === "DIVIDEND" && args.ticker) trade.ticker = args.ticker.toUpperCase();
        if (label) trade.label = label;
        const err = commitGuard(st, trade);
        if (err) throw new Error(err);
        st.trades.push(trade);
        const revision = await persistState(ctx, st);
        ctx.invalidateQueries();
        return { ok: true as const, revision, ids: [id], message: `${id} ${args.action}: ${ccy} ${formatValue(amount)}` };
      }


      if (args.action === "BUY" || args.action === "SELL") {
        const ticker = (args.ticker || "").toUpperCase();
        const mic = args.mic || "";
        const qty = args.qty ?? 0;
        const price = args.price;
        if (!ticker) throw new Error("Enter ticker.");
        if (!mic) throw new Error("Select exchange.");
        if (!qty || qty <= 0) throw new Error("Qty must be > 0.");
        if (price === undefined || Number.isNaN(price) || price < 0) {
          throw new Error("Price must be >= 0 (0 for grant).");
        }
        const ccy = eng.quoteCurrency(ticker, mic);
        if ((eng.EXCHANGE_MAP[mic]?.country || "") === "CRYPTO" && !ccy) {
          throw new Error("Crypto ticker must be a pair, e.g. BTCUSDT (not BTC).");
        }
        let fxSnap = st.fxToIDR[ccy];
        if (!fxSnap && ["USDT", "USDC", "DAI"].includes(ccy)) fxSnap = st.fxToIDR["USD"];
        fxSnap = fxSnap || 1;

        const isGrantBuy = args.action === "BUY" && price === 0;
        const feePctSnap = isGrantBuy ? 0 : args.action === "BUY" ? st.buyFeePct : st.sellFeePct;

        if (args.action === "BUY" && !isGrantBuy) {
          const fee = qty * price * (feePctSnap / 100);
          const costIDR = (qty * price + fee) * fxSnap;
          const balIDR = eng.calculateCashBalanceIDR();
          if (costIDR > balIDR + 0.01) {
            const baseRate = st.fxToIDR[st.baseCurrency] || 1;
            throw new Error(
              `Insufficient cash: need ${formatMoney(costIDR / baseRate, eng.baseSymbol())}, only ${formatMoney(balIDR / baseRate, eng.baseSymbol())} available.`,
            );
          }
        }
        const { seq, id } = nextTradeId(st);
        const trade: Trade = {
          id,
          seq,
          date,
          ticker,
          mic,
          action: args.action,
          qty,
          price,
          currency: ccy,
          fxToIDR: fxSnap,
          feePct: feePctSnap,
        };
        if (label) trade.label = label;
        const err = commitGuard(st, trade);
        if (err) throw new Error(err);
        st.trades.push(trade);
        const revision = await persistState(ctx, st);
        ctx.invalidateQueries();
        return {
          ok: true as const,
          revision,
          ids: [id],
          message: `${id} ${args.action}${isGrantBuy ? " [GRANT]" : ""}: ${qty} ${ticker} @ ${price}`,
        };
      }

      throw new Error("Unsupported transaction type.");
    },
  }),

  updateTrade: defineAction({
    description:
      "Edits one existing trade's fields (date, label, the fields of its action type, and — for BUY/SELL — the trade's own broker fee %), as the original desktop edit flow did.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      id: z.string().min(1).max(32),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      label: z.string().trim().max(200).optional(),
      ticker: z.string().trim().max(32).optional(),
      mic: z.string().trim().max(16).optional(),
      destTicker: z.string().trim().max(32).optional(),
      subAction: z.enum(["GRANT", "EXERCISE", "EXPIRED"]).optional(),
      qty: z.number().positive().max(1e12).optional(),
      price: z.number().min(0).max(1e12).optional(),
      feePct: z.number().min(0).max(100).optional(),
      amount: z.number().positive().max(1e15).optional(),
      currency: z.string().trim().max(8).optional(),
    }),
    response: okRevision,
    async handler(ctx, args): Promise<z.infer<typeof okRevision>> {
      const st = await loadForMutation(ctx, args.expectedRevision);
      const eng = engineOf(st);
      const idx = st.trades.findIndex((t) => t.id === args.id);
      const trade = st.trades[idx];
      if (idx < 0 || !trade) throw new Error(`Trade ${args.id} not found.`);

      const updated: Trade = { ...trade, date: args.date };
      if (args.label) updated.label = args.label;
      else delete updated.label;

      if (
        trade.action === "DEPOSIT" ||
        trade.action === "WITHDRAW" ||
        trade.action === "DIVIDEND" ||
        trade.action === "FEE"
      ) {
        const amount = args.amount ?? 0;
        const currency = args.currency || "";
        if (!currency) throw new Error("Select a currency.");
        if (!amount || amount <= 0) throw new Error("Amount must be > 0.");
        updated.currency = currency;
        updated.amount = amount;
        if (trade.action === "DIVIDEND") {
          if (args.ticker) updated.ticker = args.ticker.toUpperCase();
          else delete updated.ticker;
        }
      } else if (trade.action === "BUY" || trade.action === "SELL") {
        const ticker = (args.ticker || "").toUpperCase();
        const qty = args.qty ?? 0;
        const price = args.price;
        if (!ticker) throw new Error("Enter ticker.");
        if (!args.mic) throw new Error("Select exchange.");
        if (!qty || qty <= 0) throw new Error("Qty must be > 0.");
        if (price === undefined || !Number.isFinite(price) || price < 0) {
          throw new Error("Price must be >= 0.");
        }
        updated.ticker = ticker;
        updated.mic = args.mic;
        updated.qty = qty;
        updated.price = price;
        if (args.feePct !== undefined) {
          if (!Number.isFinite(args.feePct) || args.feePct < 0) {
            throw new Error("Broker fee must be >= 0%.");
          }
          updated.feePct = args.feePct;
        }
        updated.currency = eng.quoteCurrency(ticker, args.mic);
        if ((eng.EXCHANGE_MAP[args.mic]?.country || "") === "CRYPTO" && !updated.currency) {
          throw new Error("Crypto ticker must be a pair, e.g. BTCUSDT (not BTC).");
        }
        let fxSnapEdit = updated.currency ? st.fxToIDR[updated.currency] : undefined;
        if (!fxSnapEdit && updated.currency && ["USDT", "USDC", "DAI"].includes(updated.currency)) {
          fxSnapEdit = st.fxToIDR["USD"];
        }
        const currencyChanged = updated.currency !== trade.currency;
        updated.fxToIDR = currencyChanged || !(trade.fxToIDR && trade.fxToIDR > 0) ? fxSnapEdit || 1 : trade.fxToIDR;
      } else {
        const qty = args.qty ?? 0;
        const price = args.price;
        if (!args.ticker || !args.mic || !qty || qty <= 0 || price === undefined || !Number.isFinite(price) || price < 0) {
          throw new Error("Complete the derivative fields with valid values.");
        }
        updated.ticker = args.ticker.toUpperCase();
        updated.destTicker = args.destTicker ? args.destTicker.toUpperCase() : undefined;
        updated.mic = args.mic;
        updated.qty = qty;
        updated.price = price;
        if (args.subAction) updated.subAction = args.subAction;
      }

      const candidate: LoadedState = { ...st, trades: st.trades.map((t, i) => (i === idx ? updated : t)) };
      const before = engineOf(st);
      const after = engineOf(candidate);
      const touched = new Set<string>();
      for (const t of [trade, updated]) {
        if (t.ticker && t.mic) touched.add(t.ticker + "|" + t.mic);
        if (t.destTicker && t.mic) touched.add(t.destTicker + "|" + t.mic);
      }
      for (const key of touched) {
        const [tk = "", mc = ""] = key.split("|");
        const minAfter = after.minRunningQty(tk, mc);
        if (minAfter < -QTY_EPS && minAfter < before.minRunningQty(tk, mc) - QTY_EPS) {
          throw new Error(`Edit rejected: ${tk} would go short (${formatQty(-minAfter)}) at some date.`);
        }
      }
      const lowAfter = after.cashRunningLowIDR();
      if (cashGuardWorse(before.cashRunningLowIDR().low, lowAfter.low)) {
        throw new Error(`Edit rejected. ${cashGuardMsg(candidate, lowAfter.low, lowAfter.lowDate)}`);
      }
      st.trades[idx] = updated;
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true, revision };
    },
  }),

  deleteTrade: defineAction({
    description:
      "Deletes one trade (plus its linked exercise partner), rejecting the delete when the trade is the disabled original of a split or the deletion would push cash negative. Before deleting, the full pre-delete journal state is snapshotted to blob storage as a restorable backup.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      id: z.string().min(1).max(32),
    }),
    response: z.object({
      ok: z.literal(true),
      revision: z.number(),
      deleted: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const st = await loadForMutation(ctx, args.expectedRevision);
      const tr = st.trades.find((t) => t.id === args.id);
      if (!tr) throw new Error(`Trade ${args.id} not found.`);
      if (tr.consolidatedInto) {
        throw new Error("This trade is disabled (replaced by a split). Undo the split first.");
      }
      const idsToDelete = new Set<string>([args.id]);
      if (tr.linkedExerciseId) {
        const linked = st.trades.find((t) => t.id === tr.linkedExerciseId);
        if (linked && !linked.consolidatedInto) idsToDelete.add(linked.id);
      }
      st.trades.forEach((t) => {
        if (t.linkedExerciseId === args.id && !t.consolidatedInto) idsToDelete.add(t.id);
      });
      const idsArr = [...idsToDelete];

      const candidate: LoadedState = { ...st, trades: st.trades.filter((t) => !idsToDelete.has(t.id)) };
      const lowCheck = engineOf(candidate).cashRunningLowIDR();
      if (cashGuardWorse(engineOf(st).cashRunningLowIDR().low, lowCheck.low)) {
        throw new Error(`Cannot delete ${args.id}. ${cashGuardMsg(candidate, lowCheck.low, lowCheck.lowDate)}`);
      }


      const backupDoc = {
        app: "Asset Manager",
        profile: st.profile,
        exportedAt: new Date().toISOString(),
        reason: `pre-delete ${idsArr.join("+")}`,
        revision: st.revision,
        nextSeq: st.nextSeq,
        baseCurrency: st.baseCurrency,
        buyFeePct: st.buyFeePct,
        sellFeePct: st.sellFeePct,
        fxToIDR: st.fxToIDR,
        fxMeta: st.fxMeta,
        trades: st.trades,
        prices: st.prices,
        positionStatus: st.positionStatus,
        refTable: st.refTable,
      };
      await ctx.blobs.put(
        `backups/${st.profile}/rev${st.revision}-pre-delete-${args.id}.json`,
        new TextEncoder().encode(JSON.stringify(backupDoc, null, 2)),
        { contentType: "application/json" },
      );

      st.trades = st.trades.filter((t) => !idsToDelete.has(t.id));
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true as const, revision, deleted: idsArr };
    },
  }),

  splitTrade: defineAction({
    description:
      "Applies a stock split (or reverse split) to a position: the ratio is applied to the position's total available quantity — every active trade of the ticker/exchange is scaled by the same ratio (quantity × new/old, price ÷ ratio), each trade's gross stays identical and cash is unchanged. All replacements share one split group (splitRole) so a single undo restores every original trade.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      ticker: z.string().min(1).max(32),
      mic: z.string().min(1).max(16),
      oldShares: z.number().int().positive().max(100000),
      newShares: z.number().int().positive().max(100000),
      splitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({ ok: z.literal(true), revision: z.number(), splitId: z.string() }),
    async handler(ctx, args) {
      const st = await loadForMutation(ctx, args.expectedRevision);
      const eng = engineOf(st);
      const candidates = st.trades.filter(
        (t) =>
          t.ticker === args.ticker &&
          t.mic === args.mic &&
          (t.action === "BUY" || t.action === "SELL") &&
          !t.consolidatedInto,
      );
      if (candidates.length === 0) {
        throw new Error(`No active trade for ${args.ticker} to split.`);
      }
      if (args.newShares === args.oldShares) throw new Error("Split factor cannot be 1 (no change).");
      const direction = args.newShares / args.oldShares > 1 ? "Split" : "Reverse split";
      const ratioLabel = `${args.oldShares}:${args.newShares}`;

      const planned = candidates.map((trade) => {
        if (!((trade.qty ?? 0) > 0)) throw new Error("Quantity must be > 0 to split.");
        if (trade.linkedExerciseId) throw new Error("Exercise-linked trade cannot be split.");
        const qtyNew = Math.floor(((trade.qty ?? 0) * args.newShares) / args.oldShares + 1e-9);
        if (qtyNew < 1)
          throw new Error("Quantity after split would be 0. Reverse split is too large for this position.");
        const gross = (trade.qty ?? 0) * (trade.price ?? 0);
        return { trade, qtyNew, priceNew: gross / qtyNew };
      });
      let groupId = "";
      planned.forEach(({ trade, qtyNew, priceNew }, i) => {
        const { seq, id } = nextTradeId(st);
        if (i === 0) groupId = id;
        const replacement: Trade = {
          id,
          seq,
          date: trade.date,
          ticker: args.ticker,
          mic: args.mic,
          action: trade.action,
          qty: qtyNew,
          price: priceNew,
          fxToIDR: eng.tradeFxToIDR(trade),
          feePct: eng.feePctFor(trade),
          label:
            (trade.label ? trade.label + " · " : "") +
            `${direction} ${ratioLabel} (${args.splitDate})`,
          mergedFrom: [trade.id],
          isSplit: true,
          splitFrom: trade.id,
          splitRatio: ratioLabel,
          splitDate: args.splitDate,
          splitRole: groupId,
        };
        if (trade.noCash) replacement.noCash = true;
        if (trade.destTicker) replacement.destTicker = trade.destTicker;
        st.trades.push(replacement);
        trade.consolidatedInto = id;
      });
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true as const, revision, splitId: groupId };
    },
  }),

  undoSplit: defineAction({
    description:
      "Undoes a stock split: restores every original trade in the split group and removes all of the group's split replacements.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      splitId: z.string().min(1).max(32),
    }),
    response: okRevision,
    async handler(ctx, args): Promise<z.infer<typeof okRevision>> {
      const st = await loadForMutation(ctx, args.expectedRevision);
      const split = st.trades.find((t) => t.id === args.splitId);
      if (!split || !split.isSplit || !split.mergedFrom || split.mergedFrom.length === 0) {
        throw new Error("This trade is not a split trade.");
      }
      const group = split.splitRole
        ? st.trades.filter((t) => t.isSplit && t.splitRole === split.splitRole)
        : [split];
      const groupIds = new Set(group.map((t) => t.id));
      const sources = st.trades.filter(
        (t) => t.consolidatedInto && groupIds.has(t.consolidatedInto),
      );
      if (sources.length === 0) throw new Error("No source trade to restore.");
      sources.forEach((t) => {
        delete t.consolidatedInto;
      });
      st.trades = st.trades.filter((t) => !groupIds.has(t.id));
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true, revision };
    },
  }),

  setPositionStatus: defineAction({
    description:
      "Marks a position SUSPENDED or DELISTED, or clears its status. DELISTED zeroes the position and books the remaining long cost as a realized loss; clearing restores the original figures exactly.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      ticker: z.string().min(1).max(32),
      mic: z.string().min(1).max(16),
      status: z.enum(["SUSPENDED", "DELISTED"]).nullable(),
    }),
    response: okRevision,
    async handler(ctx, args): Promise<z.infer<typeof okRevision>> {
      const st = await loadForMutation(ctx, args.expectedRevision);
      const eng = engineOf(st);
      const pos = eng.calculateTickerPosition(args.ticker, args.mic);
      if (!pos) throw new Error("Position not found.");
      if (args.status === "DELISTED" && !(pos.qty > 1e-7)) {
        throw new Error("No active long position to delist.");
      }
      const key = `${args.ticker}|${args.mic}`;
      if (args.status) st.positionStatus[key] = args.status;
      else delete st.positionStatus[key];
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true, revision };
    },
  }),

  updateSettings: defineAction({
    description:
      "Updates the journal settings: default buy/sell fee percentages and the display base currency.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      buyFeePct: z.number().min(0).max(100).optional(),
      sellFeePct: z.number().min(0).max(100).optional(),
      baseCurrency: z.string().trim().min(3).max(8).optional(),
    }),
    response: okRevision,
    async handler(ctx, args): Promise<z.infer<typeof okRevision>> {
      const st = await loadForMutation(ctx, args.expectedRevision);
      if (args.buyFeePct !== undefined) st.buyFeePct = args.buyFeePct;
      if (args.sellFeePct !== undefined) st.sellFeePct = args.sellFeePct;
      if (args.baseCurrency !== undefined) {
        const ccy = args.baseCurrency.toUpperCase();


        if (!st.fxToIDR[ccy] && STABLECOINS.includes(ccy) && st.fxToIDR["USD"]) {
          st.fxToIDR[ccy] = st.fxToIDR["USD"];
        }
        if (!st.fxToIDR[ccy] && ccy !== "IDR") {
          throw new Error(`No FX rate stored for ${ccy}. Refresh exchange rates first.`);
        }
        st.baseCurrency = ccy;
      }
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true, revision };
    },
  }),

  refreshPrices: defineAction({
    description:
      "Refreshes live prices for all held, non-suspended tickers: one TradingView websocket snapshot cycle (connect, subscribe all symbols, save each symbol's first price, disconnect within a 10-second cap), with the TradingView Scanner as fallback for symbols the snapshot missed, and refreshes FX rates alongside. Runs daily on a schedule, on an adaptive interval while the app is open (5 minutes minimum; any price change resets it to 5 minutes, a cycle with no price change multiplies it by 1.5 up to a 60-minute maximum — the returned `changed` count drives that), and on demand from the Home refresh button.",
    request: z.object({ localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
    response: z.object({
      ok: z.literal(true),
      revision: z.number(),
      updated: z.number(),
      changed: z.number(),
      errors: z.array(z.string()),
      fxUpdated: z.number(),
    }),
    async handler(ctx, args) {
      const st = await loadState(ctx);
      if (!st) throw new Error("No journal yet. Create or import a profile first.");
      const { updated, changed, errors, fxUpdated } = await refreshPricesCore(st, args.localDate);

      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true as const, revision, updated, changed, errors: errors.slice(0, 30), fxUpdated };
    },
  }),

  refreshFx: defineAction({
    description:
      "Refreshes the stored FX rates (to IDR) from the currency-api feed the original app used, keeping every per-trade FX snapshot untouched.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      revision: z.number(),
      updated: z.number(),
      updatedAt: z.string(),
    }),
    async handler(ctx) {
      const st = await loadState(ctx);
      if (!st) throw new Error("No journal yet. Create or import a profile first.");
      const updated = await refreshFxInto(st);
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true as const, revision, updated, updatedAt: st.fxMeta["updatedAt"] || "" };
    },
  }),

  saveFxRates: defineAction({
    description:
      "Saves manually edited FX rates from the Settings Exchange rates sheet. Rates arrive as the value of 1 unit expressed in the base currency (the original app's fxSaveInEngine contract) and are stored as rates-to-IDR; per-trade FX snapshots are never touched.",
    request: z.object({
      expectedRevision: z.number().int().min(0),
      base: z.string().trim().min(3).max(8),
      rates: z.record(z.string(), z.number().positive().max(1e12)),
    }),
    response: okRevision,
    async handler(ctx, args): Promise<z.infer<typeof okRevision>> {
      const st = await loadForMutation(ctx, args.expectedRevision);
      const base = args.base.toUpperCase();
      if (base !== st.baseCurrency) {
        throw new Error(`Rates must be expressed in the base currency (${st.baseCurrency}).`);
      }
      const baseRate = st.fxToIDR[base];
      if (!baseRate || !(baseRate > 0)) {
        throw new Error(`No stored FX rate for the base currency ${base}.`);
      }
      for (const [k, v] of Object.entries(args.rates)) {
        const ccy = k.toUpperCase();
        if (ccy === base) continue;
        if (!Number.isFinite(v) || v <= 0) throw new Error(`Rate ${ccy} must be > 0.`);
        st.fxToIDR[ccy] = v * baseRate;
      }
      const revision = await persistState(ctx, st);
      ctx.invalidateQueries();
      return { ok: true, revision };
    },
  }),

  createProfile: defineAction({
    description: "Creates a new empty journal profile (the active profile's FX rates are copied over).",
    request: z.object({
      name: z.string().trim().min(1).max(40),
      baseCurrency: z
        .string()
        .trim()
        .regex(/^[A-Za-z]{3,5}$/, "Invalid base currency.")
        .optional(),
    }),
    response: z.object({ ok: z.literal(true), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const name = validProfileName(args.name);
      const existing = await db.select().from(schema.profiles).where(eq(schema.profiles.name, name));
      if (existing[0]) throw new Error(`Profile "${name}" already exists.`);
      const active = await loadState(ctx);
      await db.insert(schema.profiles).values({ name, createdAt: Date.now() });
      const st: LoadedState = {
        profile: name,
        trades: [],
        prices: {},
        positionStatus: {},
        revision: -1,
        nextSeq: 1,
        baseCurrency: (args.baseCurrency || "IDR").toUpperCase(),
        buyFeePct: 0.15,
        sellFeePct: 0.25,
        fxToIDR: active ? { ...active.fxToIDR } : { IDR: 1 },
        fxMeta: active ? { ...active.fxMeta } : {},
        refTable: active?.refTable ?? (await loadRefTable(db)),
      };
      await persistState(ctx, st);
      if (!(await getActiveProfile(db))) {
        await db
          .insert(schema.settings)
          .values({ key: "active_profile", value: name })
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: name } });
      }
      ctx.invalidateQueries();
      return { ok: true as const, name };
    },
  }),

  switchProfile: defineAction({
    description: "Switches the active journal profile.",
    request: z.object({ name: z.string().min(1).max(40) }),
    response: z.object({ ok: z.literal(true), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.profiles).where(eq(schema.profiles.name, args.name));
      if (!existing[0]) throw new Error(`Profile "${args.name}" not found.`);
      await db
        .insert(schema.settings)
        .values({ key: "active_profile", value: args.name })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value: args.name } });
      ctx.invalidateQueries();
      return { ok: true as const, name: args.name };
    },
  }),

  renameProfile: defineAction({
    description: "Renames a journal profile, moving all of its rows to the new name.",
    request: z.object({
      from: z.string().min(1).max(40),
      to: z.string().trim().min(1).max(40),
    }),
    response: z.object({ ok: z.literal(true), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const to = validProfileName(args.to);
      const fromRows = await db.select().from(schema.profiles).where(eq(schema.profiles.name, args.from));
      if (!fromRows[0]) throw new Error(`Profile "${args.from}" not found.`);
      const toRows = await db.select().from(schema.profiles).where(eq(schema.profiles.name, to));
      if (toRows[0]) throw new Error(`Profile "${to}" already exists.`);
      const stmts: BatchItem<"sqlite">[] = [
        db.update(schema.profiles).set({ name: to }).where(eq(schema.profiles.name, args.from)),
        db.update(schema.trades).set({ profile: to }).where(eq(schema.trades.profile, args.from)),
        db.update(schema.priceCache).set({ profile: to }).where(eq(schema.priceCache.profile, args.from)),
        db.update(schema.positionStatus).set({ profile: to }).where(eq(schema.positionStatus.profile, args.from)),
        db.update(schema.profileMeta).set({ profile: to }).where(eq(schema.profileMeta.profile, args.from)),
      ];
      const active = await getActiveProfile(db);
      if (active === args.from) {
        stmts.push(
          db
            .insert(schema.settings)
            .values({ key: "active_profile", value: to })
            .onConflictDoUpdate({ target: schema.settings.key, set: { value: to } }),
        );
      }
      const [first, ...rest] = stmts;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { ok: true as const, name: to };
    },
  }),

  deleteProfile: defineAction({
    description:
      "Deletes a non-active journal profile and all of its rows, after saving a restorable backup of its journal to blob storage. The active profile and the last remaining profile cannot be deleted.",
    request: z.object({ name: z.string().min(1).max(40) }),
    response: z.object({ ok: z.literal(true), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.profiles);
      if (all.length <= 1) throw new Error("Cannot delete the last profile.");
      const active = await getActiveProfile(db);
      if (active === args.name) throw new Error("Cannot delete the active profile. Switch first.");


      const doomed = await loadState(ctx, args.name);
      if (doomed) {
        const backupDoc = {
          app: "Asset Manager",
          profile: doomed.profile,
          exportedAt: new Date().toISOString(),
          reason: "pre-delete-profile",
          revision: doomed.revision,
          nextSeq: doomed.nextSeq,
          baseCurrency: doomed.baseCurrency,
          buyFeePct: doomed.buyFeePct,
          sellFeePct: doomed.sellFeePct,
          fxToIDR: doomed.fxToIDR,
          fxMeta: doomed.fxMeta,
          trades: doomed.trades,
          prices: doomed.prices,
          positionStatus: doomed.positionStatus,
        };
        await ctx.blobs.put(
          `backups/${doomed.profile}/rev${doomed.revision}-pre-delete-profile.json`,
          new TextEncoder().encode(JSON.stringify(backupDoc, null, 2)),
          { contentType: "application/json" },
        );
      }
      const stmts: BatchItem<"sqlite">[] = [
        db.delete(schema.profiles).where(eq(schema.profiles.name, args.name)),
        db.delete(schema.trades).where(eq(schema.trades.profile, args.name)),
        db.delete(schema.priceCache).where(eq(schema.priceCache.profile, args.name)),
        db.delete(schema.positionStatus).where(eq(schema.positionStatus.profile, args.name)),
        db.delete(schema.profileMeta).where(eq(schema.profileMeta.profile, args.name)),
        db.delete(schema.portfolioDaily).where(eq(schema.portfolioDaily.profile, args.name)),
        db
          .delete(schema.settings)
          .where(eq(schema.settings.key, `portfolio_daily_meta_${args.name}`)),
      ];
      const [first, ...rest] = stmts;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { ok: true as const, name: args.name };
    },
  }),

  getCompanyLogo: defineAction({
    description:
      "Returns the company logo for one position (ticker + MIC), from the local logo cache when present. On a cache miss it downloads the logo from TradingView once, stores the image bytes in blob storage plus a logo_cache row, and returns the local URL; a symbol TradingView has no logo for is negative-cached so it is never re-fetched, and the caller falls back to the initials avatar.",
    request: z.object({
      ticker: z.string().trim().min(1).max(32),
      mic: z.string().trim().min(1).max(16),
    }),
    response: z.object({
      found: z.boolean(),
      url: z.string().nullable(),
      cached: z.boolean(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ found: boolean; url: string | null; cached: boolean }> {
      const db = ctx.db<typeof schema>();
      const ticker = args.ticker.toUpperCase();
      const mic = args.mic.toUpperCase();
      const refTable = await loadRefTable(db);
      const ref = refTable.find((r) => r.mic === mic);
      const prefix = (ref?.prefix_tradingview || "").trim();
      if (!ref || !prefix) return { found: false, url: null, cached: false };


      const symbol = ticker.startsWith(prefix.toUpperCase()) ? ticker : prefix + ticker;


      const rows = await db
        .select()
        .from(schema.logoCache)
        .where(eq(schema.logoCache.symbol, symbol));
      const row = rows[0];
      if (row) {
        if (row.status === "ok" && row.blobKey) {
          return { found: true, url: await ctx.blobs.getUrl(row.blobKey), cached: true };
        }
        return { found: false, url: null, cached: true };
      }


      const blobKey = await fetchTvLogo(ctx, symbol, ref, ticker);
      if (blobKey) {
        return { found: true, url: await ctx.blobs.getUrl(blobKey), cached: false };
      }
      return { found: false, url: null, cached: false };
    },
  }),

  syncCompanyLogos: defineAction({
    description:
      "Bulk-fills the local logo cache for every position in the active portfolio in one pass (invoked by the Home manual Refresh button only, never by the automatic price cycle). Symbols already in logo_cache — with a logo or a recorded miss — are skipped with zero TradingView requests; only uncached symbols are resolved (batched TradingView Scanner logoid lookup, then the symbol-logo CDN download, crypto via the XTVC pattern) and stored. Returns per-outcome counts.",
    request: z.object({}),
    response: z.object({
      total: z.number(),
      downloaded: z.number(),
      alreadyCached: z.number(),
      alreadyMissing: z.number(),
      noLogo: z.number(),
      failed: z.number(),
    }),
    async handler(ctx): Promise<LogoSyncCounts> {
      const st = await loadState(ctx);
      if (!st) {
        return { total: 0, downloaded: 0, alreadyCached: 0, alreadyMissing: 0, noLogo: 0, failed: 0 };
      }
      return await syncAllLogos(ctx, st);
    },
  }),

  getHomePanelOrder: defineAction({
    description:
      "Returns the saved Home panel order (chart, performers, overview, allocation) as arranged by the user, or an empty list when it was never changed.",
    request: z.object({}),
    response: z.object({ order: z.array(z.string()) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "home_panel_order"));
      let order: string[] = [];
      try {
        const parsed = JSON.parse(rows[0]?.value || "[]") as unknown;
        if (Array.isArray(parsed)) order = parsed.filter((x): x is string => typeof x === "string");
      } catch {
        order = [];
      }
      return { order };
    },
  }),

  saveHomePanelOrder: defineAction({
    description:
      "Saves the Home panel order arranged by the user so it persists unchanged until the user rearranges it again.",
    request: z.object({
      order: z.array(z.string().trim().min(1).max(32)).min(1).max(8),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const known = ["chart", "performers", "overview", "allocation"];
      const order = [...new Set(args.order)].filter((id) => known.includes(id));
      for (const id of known) if (!order.includes(id)) order.push(id);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "home_panel_order", value: JSON.stringify(order) })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value: JSON.stringify(order) } });
      return { ok: true as const };
    },
  }),

  getHeaderColors: defineAction({
    description:
      "Returns the single header-bar color applied to every page (the user's current color, which is also the built-in default), plus the header opacity (0-100) and backdrop blur in px. A legacy per-page map stored by an earlier build resolves to its first page color.",
    request: z.object({}),
    response: headerColorResponse,
    async handler(ctx): Promise<z.infer<typeof headerColorResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "header_colors"));
      let color: string | null = null;
      let opacity = DEFAULT_HEADER_OPACITY;
      let blur = DEFAULT_HEADER_BLUR;
      try {
        const parsed = JSON.parse(rows[0]?.value || "{}") as Record<string, unknown>;
        opacity = validHeaderOpacity(parsed["opacity"]);
        blur = validHeaderBlur(parsed["blur"]);
        const direct = parsed["color"];
        if (typeof direct === "string" && /^#[0-9a-fA-F]{6}$/.test(direct)) {
          color = direct;
        } else {


          for (const page of LEGACY_HEADER_PAGES) {
            const v = parsed[page];
            if (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v)) {
              color = v;
              break;
            }
          }
        }
      } catch (e) {
      }
      return { color: color ?? DEFAULT_HEADER_COLOR, opacity, blur };
    },
  }),

  saveHeaderColors: defineAction({
    description:
      "Saves the single header-bar color applied to every page at once (null returns all pages to the default color), together with the header opacity (0-100) and backdrop blur in px.",
    request: headerColorShape,
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const stored: Record<string, unknown> = {
        opacity: args.opacity ?? DEFAULT_HEADER_OPACITY,
        blur: args.blur ?? DEFAULT_HEADER_BLUR,
      };
      if (args.color) stored["color"] = args.color;
      const value = JSON.stringify(stored);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "header_colors", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      return { ok: true as const };
    },
  }),

  getShellStyle: defineAction({
    description:
      "Returns the app shell style chosen in Settings: the bottom navigation shell's color (the user's current color, which is also the built-in default), its opacity (0-100), and its backdrop blur in px.",
    request: z.object({}),
    response: shellStyleResponse,
    async handler(ctx): Promise<z.infer<typeof shellStyleResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "shell_style"));
      let color: string | null = null;
      let opacity = DEFAULT_SHELL_OPACITY;
      let blur = DEFAULT_SHELL_BLUR;
      try {
        const parsed = JSON.parse(rows[0]?.value || "{}") as Record<string, unknown>;
        opacity = validShellOpacity(parsed["opacity"]);
        blur = validShellBlur(parsed["blur"]);
        const direct = parsed["color"];
        if (typeof direct === "string" && /^#[0-9a-fA-F]{6}$/.test(direct)) {
          color = direct;
        }
      } catch (e) {
      }
      return { color: color ?? DEFAULT_SHELL_COLOR, opacity, blur };
    },
  }),

  saveShellStyle: defineAction({
    description:
      "Saves the app shell style chosen in Settings: the bottom navigation shell's color (null returns it to the default color), its opacity (0-100), and its backdrop blur in px.",
    request: shellStyleShape,
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const stored: Record<string, unknown> = {
        opacity: args.opacity ?? DEFAULT_SHELL_OPACITY,
        blur: args.blur ?? DEFAULT_SHELL_BLUR,
      };
      if (args.color) stored["color"] = args.color;
      const value = JSON.stringify(stored);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "shell_style", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      return { ok: true as const };
    },
  }),

  getTableStyle: defineAction({
    description:
      "Returns the Panels style chosen in Settings: the color of the panel, card, table and list surfaces on every page (the user's current color, which is also the built-in default), their opacity (0-100), and their backdrop blur in px.",
    request: z.object({}),
    response: tableStyleResponse,
    async handler(ctx): Promise<z.infer<typeof tableStyleResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "table_style"));
      let color: string | null = null;
      let opacity = DEFAULT_TABLE_OPACITY;
      let blur = DEFAULT_TABLE_BLUR;
      try {
        const parsed = JSON.parse(rows[0]?.value || "{}") as Record<string, unknown>;
        opacity = validTableOpacity(parsed["opacity"]);
        blur = validTableBlur(parsed["blur"]);
        const direct = parsed["color"];
        if (typeof direct === "string" && /^#[0-9a-fA-F]{6}$/.test(direct)) {
          color = direct;
        }
      } catch (e) {
      }
      return { color: color ?? DEFAULT_TABLE_COLOR, opacity, blur };
    },
  }),

  saveTableStyle: defineAction({
    description:
      "Saves the Panels style chosen in Settings: the color of the panel, card, table and list surfaces on every page (null returns them to the default color), their opacity (0-100), and their backdrop blur in px.",
    request: tableStyleShape,
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const stored: Record<string, unknown> = {
        opacity: args.opacity ?? DEFAULT_TABLE_OPACITY,
        blur: args.blur ?? DEFAULT_TABLE_BLUR,
      };
      if (args.color) stored["color"] = args.color;
      const value = JSON.stringify(stored);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "table_style", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      return { ok: true as const };
    },
  }),

  getPurchaseUnit: defineAction({
    description:
      "Returns the user's display unit setting (Order unit): the unit quantities are displayed in (lot or shares) and the conversion (1 lot = lotSize shares). Defaults to lot with 1 lot = 100 shares when never set; values stored by the older five-option model are migrated on read.",
    request: z.object({}),
    response: purchaseUnitResponse,
    async handler(ctx): Promise<z.infer<typeof purchaseUnitResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "purchase_unit"));
      try {
        const parsed = JSON.parse(rows[0]?.value || "{}") as Record<string, unknown>;
        const unit = purchaseUnitKind.safeParse(parsed["unit"]);
        const size = validLotSize(parsed["lotSize"]);
        if (unit.success && size !== null) {
          return { unit: unit.data, lotSize: size };
        }


        const legacySize = validLotSize(parsed["customLotSize"]) ?? 100;
        switch (parsed["unit"]) {
          case "lot100":
            return { unit: "lot", lotSize: 100 };
          case "lot1000":
            return { unit: "lot", lotSize: 1000 };
          case "custom":
            return { unit: "lot", lotSize: legacySize };
          case "shares":
          case "fractional":
            return { unit: "shares", lotSize: legacySize };
        }
      } catch (e) {
      }
      return { ...DEFAULT_PURCHASE_UNIT };
    },
  }),

  savePurchaseUnit: defineAction({
    description:
      "Saves the display unit setting (Order unit) chosen in Settings: the unit quantities are displayed in (lot or shares) plus the conversion (1 lot = lotSize shares).",
    request: purchaseUnitShape,
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const value = JSON.stringify({ unit: args.unit, lotSize: args.lotSize });
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "purchase_unit", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      return { ok: true as const };
    },
  }),

  getBenchmark: defineAction({
    description:
      "Returns the benchmark index chosen for the Home Portfolio Performance chart (IHSG by default, or 'none' when the benchmark line is off). The choice is shared by the picker in the chart and the Benchmark row in Settings.",
    request: z.object({}),
    response: benchmarkResponse,
    async handler(ctx): Promise<z.infer<typeof benchmarkResponse>> {
      const db = ctx.db<typeof schema>();
      return { id: await readBenchmarkId(db) };
    },
  }),

  saveBenchmark: defineAction({
    description:
      "Saves the benchmark index selected for the Home Portfolio Performance chart ('none' turns the benchmark line off). The same saved choice drives both the chart picker and Settings → Benchmark.",
    request: z.object({ id: benchmarkId }),
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const value = JSON.stringify({ id: args.id });
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "benchmark", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      return { ok: true as const };
    },
  }),

  getBenchmarkHistory: defineAction({
    description:
      "Returns the daily closing history of one benchmark index (about 10 years) fetched from the Yahoo Finance chart API for its Yahoo ticker and cached server-side, so the Home chart can draw the benchmark's cumulative return over the same period as the portfolio. Returns an empty point list when the index data cannot be fetched and nothing is cached.",
    request: z.object({ id: benchmarkId }),
    response: benchmarkHistoryResponse,
    async handler(ctx, args): Promise<z.infer<typeof benchmarkHistoryResponse>> {
      const def = BENCHMARKS.find((b) => b.id === args.id);
      if (!def) return { id: args.id, points: [], fetchedAt: 0 };
      const hist = await loadBenchmarkHistory(ctx, def);
      return { id: args.id, points: hist.points, fetchedAt: hist.fetchedAt };
    },
  }),

  getPortfolioSeries: defineAction({
    description:
      "Returns the active profile's daily portfolio state series for the Home Portfolio Performance chart: one row per calendar day from the first trade through the previous day (yesterday) with portfolio value (cash plus positions valued at that day's historical Yahoo Finance closes), realized P&L, unrealized P&L, gross deposits and cumulative buy cost, all in the base currency. The series deliberately stops at the previous day — today's closes are still moving — so the stored rows in the portfolio_daily table are final for the whole day: they are recomputed only when the journal's trades (or trade-math settings) change or a new day begins, never because of an intraday price refresh; otherwise the stored rows are returned as-is. Live display figures elsewhere are unaffected and keep using today's prices.",
    request: z.object({}),
    response: portfolioSeriesResponse,
    async handler(ctx): Promise<z.infer<typeof portfolioSeriesResponse>> {
      const db = ctx.db<typeof schema>();
      const st = await loadState(ctx);
      if (!st || !st.trades.length) return { points: [], computedAt: 0 };
      const meta = await readDailyMeta(db, st.profile);
      if (!dailyMetaFresh(meta, st)) await computePortfolioDaily(ctx, st);
      const rows = await readDailyRows(db, st.profile);
      return {
        points: rows.map((r) => ({
          d: r.date,
          value: r.value,
          realized: r.realized,
          unrealized: r.unrealized,
          deposits: r.deposits,
          buyCost: r.buyCost,
        })),
        computedAt: rows[0]?.computedAt ?? 0,
      };
    },
  }),

  getBackground: defineAction({
    description:
      "Returns the page background chosen in Settings: which background is active (the bundled Finance Doodle pattern, the Ashfall WebGL shader animation, the Snowfall WebGL shader animation, or the user's uploaded Custom image), the saved Background Size for image backgrounds (defaults to tile), and the uploaded custom image's URL (null when none was uploaded). Ashfall at Tile size is the default when nothing was ever chosen; a stored choice that is no longer offered, or Custom image with no uploaded image, falls back to Ashfall.",
    request: z.object({}),
    response: backgroundResponse,
    async handler(ctx): Promise<z.infer<typeof backgroundResponse>> {
      const db = ctx.db<typeof schema>();
      const stored = await readStoredBackground(db);
      let customUrl: string | null = null;
      if (stored.blobKey) {
        try {


          const meta = await ctx.blobs.head(stored.blobKey);
          if (meta) customUrl = await ctx.blobs.getUrl(stored.blobKey);
        } catch {
          customUrl = null;
        }
      }
      return {
        choice:
          stored.choice === "custom" && !customUrl ? "ashfall" : stored.choice,
        backgroundSize: stored.size,
        customUrl,
      };
    },
  }),

  saveBackground: defineAction({
    description:
      "Saves which page background Settings selected (the bundled Finance Doodle pattern, the Ashfall WebGL shader animation, the Snowfall WebGL shader animation, or the uploaded Custom image); the choice applies to every page. Selecting Custom image before any image was uploaded is rejected.",
    request: backgroundSaveShape,
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const db = ctx.db<typeof schema>();
      if (args.choice === "custom") {
        const stored = await readStoredBackground(db);
        if (!stored.blobKey) throw new Error("Upload an image first to use Custom image.");
      }
      await writeBackgroundChoice(db, args.choice);
      return { ok: true as const };
    },
  }),

  uploadCustomBackground: defineAction({
    description:
      "Uploads the user's own image as the Custom page background (Settings → Background): stores the image bytes in blob storage, makes Custom image the active background, and returns its URL. Accepts JPEG, PNG, WebP or GIF up to 5 MB.",
    request: z.object({
      dataBase64: z.string().min(1).max(7_500_000),
      mimeType: z.string().min(1).max(100),
    }),
    response: z.object({ ok: z.literal(true), url: z.string() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; url: string }> {
      if (!CUSTOM_BG_MIME_TYPES.includes(args.mimeType)) {
        throw new Error("Image must be JPEG, PNG, WebP or GIF.");
      }
      let bytes: Uint8Array;
      try {
        bytes = decodeBase64(args.dataBase64);
      } catch {
        throw new Error("Image data could not be read. Try again.");
      }
      if (bytes.byteLength === 0) throw new Error("Image is empty.");
      if (bytes.byteLength > CUSTOM_BG_MAX_BYTES) {
        throw new Error("Image is too large (max 5 MB).");
      }
      await ctx.blobs.put(CUSTOM_BG_BLOB_KEY, bytes, { contentType: args.mimeType });
      const db = ctx.db<typeof schema>();
      const stored = await readStoredBackground(db);
      await writeStoredBackground(db, {
        ...stored,
        choice: "custom",
        blobKey: CUSTOM_BG_BLOB_KEY,
        contentType: args.mimeType,
      });
      ctx.invalidateQueries();
      return { ok: true as const, url: await ctx.blobs.getUrl(CUSTOM_BG_BLOB_KEY) };
    },
  }),

  deleteCustomBackground: defineAction({
    description:
      "Removes the user's uploaded Custom background image for good: deletes the image blob (including any copy referenced by the legacy background library left over from before the Custom CSS removal, whose row is deleted too so the image cannot be silently re-adopted), clears the stored reference, and verifies afterwards that neither the settings nor blob storage still hold the image — it throws if the image is still there. If Custom image was the active background, Ashfall becomes active again. The bundled backgrounds and the Background Size are unchanged.",
    request: z.object({}),
    response: okOnlyResponse,
    async handler(ctx): Promise<z.infer<typeof okOnlyResponse>> {
      const db = ctx.db<typeof schema>();
      const stored = await readStoredBackground(db);
      const legacyRows = await db
        .select()
        .from(schema.settings)
        .where(eq(schema.settings.key, "app_background_library"));
      const keys = new Set<string>();
      keys.add(CUSTOM_BG_BLOB_KEY);
      if (stored.blobKey) keys.add(stored.blobKey);
      for (const key of allLibraryBlobKeys(legacyRows[0]?.value)) keys.add(key);
      for (const key of keys) {
        try {
          await ctx.blobs.delete(key);
        } catch {

        }
      }


      if (legacyRows.length > 0) {
        await db
          .delete(schema.settings)
          .where(eq(schema.settings.key, "app_background_library"));
      }
      await writeStoredBackground(db, {
        ...stored,
        choice: stored.choice === "custom" ? "ashfall" : stored.choice,
        blobKey: null,
        contentType: null,
      });

      const after = await readStoredBackground(db);
      if (after.blobKey) {
        throw new Error("The custom image could not be removed. Please try again.");
      }
      for (const key of keys) {
        let meta: Awaited<ReturnType<typeof ctx.blobs.head>> = null;
        try {
          meta = await ctx.blobs.head(key);
        } catch {
          meta = null;
        }
        if (meta) {
          throw new Error("The custom image could not be removed. Please try again.");
        }
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  saveBackgroundSize: defineAction({
    description:
      "Saves the Background Size selected in Settings → Background (auto = original image size, cover = fill the whole area without changing proportions, contain = show the whole image without cropping, stretch = stretch the image to fill the area, tile = repeat the image like a tile pattern, center = place the image in the center, fit = fit the image width to the area). The size applies to image backgrounds (Finance Doodle and the uploaded Custom image) on every page; it defaults to tile. The active background itself is not changed.",
    request: backgroundSizeSaveShape,
    response: okOnlyResponse,
    async handler(ctx, args): Promise<z.infer<typeof okOnlyResponse>> {
      const db = ctx.db<typeof schema>();
      const stored = await readStoredBackground(db);
      await writeBackgroundChoice(db, stored.choice, args.size);
      return { ok: true as const };
    },
  }),

  getWidgetTopPanel: defineAction({
    description:
      "Returns everything the home-screen widget needs to show the Home page's hero (account summary) stats: Market Value, XIRR, total investment, unrealized P&L, realized P&L, cash balance and total equity (cash + Market Value), all live from today's prices, plus the currency symbol. Deliberately small — a few KB at most — so the widget snapshot stays loadable; it never sends trades, prices, the reference table, or logos.",
    request: z.object({}),
    response: widgetTopPanelResponse,
    async handler(ctx): Promise<z.infer<typeof widgetTopPanelResponse>> {
      const out: z.infer<typeof widgetTopPanelResponse> = {
        seeded: false,
        panel: "hero",
        benchName: null,
        start: "",
        end: "",
        port: [],
        bench: [],
        portPct: null,
        benchPct: null,
        positions: 0,
        inProfit: 0,
        inLoss: 0,
        best: [],
        worst: [],
        alloc: [],
        marketValue: 0,
        allTimeReturn: null,
        xirr: null,
        todayPnl: null,
        todayPnlPct: null,
        todayPnlCount: 0,
        totalInvestment: 0,
        unrealizedPnl: 0,
        realizedPnl: 0,
        balance: 0,
        totalEquity: 0,
        sym: "Rp ",
      };
      const st = await loadState(ctx);
      if (!st) return out;
      out.seeded = true;
      const snap = engineOf(st).snapshot();


      const todayBase = snap.cash + snap.mv;
      out.sym = snap.sym;
      out.marketValue = snap.mv;
      out.allTimeReturn = snap.returnOnDeposits;
      out.xirr = snap.irr;
      out.todayPnl = snap.todayPnlCount === 0 ? null : snap.todayPnl;
      out.todayPnlPct =
        snap.todayPnlCount === 0 ? null : todayBase > 0 ? (snap.todayPnl / todayBase) * 100 : 0;
      out.todayPnlCount = snap.todayPnlCount;
      out.totalInvestment = snap.cost;
      out.unrealizedPnl = snap.mv - snap.cost;
      out.realizedPnl = snap.realized;
      out.balance = snap.cash;
      out.totalEquity = snap.mv + snap.cash;
      return out;
    },
  }),

} satisfies ActionsModule;


const SCANNER_SLUGS: Record<string, string> = {
  "UNITED STATES": "america",
  "UNITED KINGDOM": "uk",
  "SOUTH KOREA": "korea",
  "SOUTH AFRICA": "rsa",
  "SAUDI ARABIA": "ksa",
  "TÜRKİYE": "turkey",
  TURKIYE: "turkey",
  "HONG KONG": "hongkong",
  HONGKONG: "hongkong",
  PHILIPPINES: "philippines",
  "UNITED ARAB EMIRATES": "uae",
};


const TV_LOGO_BASE = "https://s3-symbol-logo.tradingview.com";
const CRYPTO_QUOTE_SUFFIXES = [
  "FDUSD",
  "USDT",
  "USDC",
  "BUSD",
  "TUSD",
  "USD",
  "EUR",
  "GBP",
  "BRL",
  "TRY",
  "IDR",
  "JPY",
  "AUD",
  "BTC",
  "ETH",
  "BNB",
];


async function recordLogoMiss(db: Db, symbol: string, sourceUrl: string | null): Promise<void> {
  await db
    .insert(schema.logoCache)
    .values({
      symbol,
      status: "missing",
      blobKey: null,
      contentType: null,
      sourceUrl,
      fetchedAt: Date.now(),
    })
    .onConflictDoNothing();
}


function cryptoLogoUrl(ticker: string): string | null {
  let base = ticker;
  for (const q of CRYPTO_QUOTE_SUFFIXES) {
    if (base.length > q.length && base.endsWith(q)) {
      base = base.slice(0, -q.length);
      break;
    }
  }
  if (base && base !== ticker) return `${TV_LOGO_BASE}/crypto/XTVC${base}.svg`;
  return null;
}

type LogoStoreResult = "ok" | "missing" | "transient";


async function downloadAndStoreLogo(
  ctx: Ctx,
  symbol: string,
  logoUrl: string,
): Promise<LogoStoreResult> {
  const db = ctx.db<typeof schema>();
  try {
    const img = await fetchWithTimeout(logoUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
    const contentType = img.headers.get("content-type") || "";
    if (!img.ok || !contentType.startsWith("image/")) {
      await recordLogoMiss(db, symbol, logoUrl);
      return "missing";
    }
    const bytes = await img.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > 512 * 1024) {
      await recordLogoMiss(db, symbol, logoUrl);
      return "missing";
    }
    const blobKey = `logos/${symbol.replace(/[^A-Za-z0-9._-]/g, "_")}`;
    await ctx.blobs.put(blobKey, bytes, { contentType });
    await db
      .insert(schema.logoCache)
      .values({
        symbol,
        status: "ok",
        blobKey,
        contentType,
        sourceUrl: logoUrl,
        fetchedAt: Date.now(),
      })

      .onConflictDoUpdate({
        target: schema.logoCache.symbol,
        set: { status: "ok", blobKey, contentType, sourceUrl: logoUrl, fetchedAt: Date.now() },
      });
    return "ok";
  } catch (e) {
    return "transient";
  }
}


async function fetchTvLogo(
  ctx: Ctx,
  symbol: string,
  ref: RefRow,
  ticker: string,
): Promise<string | null> {
  const db = ctx.db<typeof schema>();

  let logoUrl: string | null = null;
  try {
    const countryU = (ref.country || "").toUpperCase();
    const slug = SCANNER_SLUGS[countryU] || countryU.toLowerCase().replace(/ /g, "");
    if (slug) {
      const res = await fetchWithTimeout(`https://scanner.tradingview.com/${slug}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
        body: JSON.stringify({
          symbols: { query: { types: [] }, tickers: [symbol] },
          columns: ["logoid"],
          range: [0, 1],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: { d?: (string | null)[] }[] };
        const logoid = json.data?.[0]?.d?.[0];
        if (typeof logoid === "string" && logoid) {
          logoUrl = `${TV_LOGO_BASE}/${logoid}.svg`;
        }
      }
    }
    if (!logoUrl && countryU === "CRYPTO") {
      logoUrl = cryptoLogoUrl(ticker);
    }
  } catch {
    return null;
  }
  if (!logoUrl) {
    await recordLogoMiss(db, symbol, null);
    return null;
  }

  const stored = await downloadAndStoreLogo(ctx, symbol, logoUrl);
  return stored === "ok" ? `logos/${symbol.replace(/[^A-Za-z0-9._-]/g, "_")}` : null;
}


const LOGO_SYNC_CONCURRENCY = 8;

type LogoSyncCounts = {
  total: number;
  downloaded: number;
  alreadyCached: number;
  alreadyMissing: number;
  noLogo: number;
  failed: number;
};

async function syncAllLogos(ctx: Ctx, st: LoadedState): Promise<LogoSyncCounts> {
  const db = ctx.db<typeof schema>();
  const counts: LogoSyncCounts = {
    total: 0,
    downloaded: 0,
    alreadyCached: 0,
    alreadyMissing: 0,
    noLogo: 0,
    failed: 0,
  };


  const snap = engineOf(st).snapshot();
  const positions = new Map<string, { ticker: string; mic: string }>();
  for (const r of snap.rows) {
    const ticker = r.ticker.toUpperCase();
    const mic = r.mic.toUpperCase();
    const key = `${ticker}|${mic}`;
    if (!positions.has(key)) positions.set(key, { ticker, mic });
  }
  counts.total = positions.size;

  const refByMic = new Map(st.refTable.map((r) => [r.mic, r]));
  type Item = { symbol: string; ref: RefRow; ticker: string };
  const items: Item[] = [];
  for (const { ticker, mic } of positions.values()) {
    const ref = refByMic.get(mic);
    const prefix = (ref?.prefix_tradingview || "").trim();
    if (!ref || !prefix) {
      counts.failed++;
      continue;
    }
    const symbol = ticker.startsWith(prefix.toUpperCase()) ? ticker : prefix + ticker;
    items.push({ symbol, ref, ticker });
  }


  const cacheRows = await db.select().from(schema.logoCache);
  const cacheBySymbol = new Map(cacheRows.map((r) => [r.symbol, r.status]));
  const todo: Item[] = [];
  for (const it of items) {
    const status = cacheBySymbol.get(it.symbol);
    if (status === "ok") counts.alreadyCached++;
    else if (status === "missing") counts.alreadyMissing++;
    else todo.push(it);
  }
  if (todo.length === 0) return counts;


  const logoidBySymbol = new Map<string, string | null>();
  const batchFailed = new Set<string>();
  const bySlug = new Map<string, Item[]>();
  for (const it of todo) {
    const countryU = (it.ref.country || "").toUpperCase();
    const slug = SCANNER_SLUGS[countryU] || countryU.toLowerCase().replace(/ /g, "");
    if (!slug) {
      batchFailed.add(it.symbol);
      continue;
    }
    if (!bySlug.has(slug)) bySlug.set(slug, []);
    (bySlug.get(slug) as Item[]).push(it);
  }
  for (const [slug, group] of bySlug.entries()) {
    for (let i = 0; i < group.length; i += 200) {
      const batch = group.slice(i, i + 200);
      try {
        const res = await fetchWithTimeout(`https://scanner.tradingview.com/${slug}/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
          body: JSON.stringify({
            symbols: { query: { types: [] }, tickers: batch.map((b) => b.symbol) },
            columns: ["logoid"],
            range: [0, batch.length],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          data?: { s: string; d?: (string | null)[] }[];
        };
        const found = new Map<string, string | null>();
        for (const row of json.data || []) {
          const logoid = row.d?.[0];
          found.set(row.s, typeof logoid === "string" && logoid ? logoid : null);
        }
        for (const b of batch) logoidBySymbol.set(b.symbol, found.get(b.symbol) ?? null);
      } catch {
        for (const b of batch) batchFailed.add(b.symbol);
      }
    }
  }


  const downloads: { symbol: string; logoUrl: string }[] = [];
  for (const it of todo) {
    if (batchFailed.has(it.symbol)) {
      counts.failed++;
      continue;
    }
    const logoid = logoidBySymbol.get(it.symbol);
    let logoUrl: string | null = logoid ? `${TV_LOGO_BASE}/${logoid}.svg` : null;
    if (!logoUrl && (it.ref.country || "").toUpperCase() === "CRYPTO") {
      logoUrl = cryptoLogoUrl(it.ticker);
    }
    if (!logoUrl) {
      await recordLogoMiss(db, it.symbol, null);
      counts.noLogo++;
      continue;
    }
    downloads.push({ symbol: it.symbol, logoUrl });
  }
  let next = 0;
  const workers = Array.from(
    { length: Math.min(LOGO_SYNC_CONCURRENCY, downloads.length) },
    async () => {
      while (next < downloads.length) {
        const item = downloads[next++] as { symbol: string; logoUrl: string };
        const stored = await downloadAndStoreLogo(ctx, item.symbol, item.logoUrl);
        if (stored === "ok") counts.downloaded++;
        else if (stored === "missing") counts.noLogo++;
        else counts.failed++;
      }
    },
  );
  await Promise.all(workers);
  return counts;
}


const TV_WS_FIELDS = [
  "base-currency-logoid",
  "ch",
  "chp",
  "currency-logoid",
  "currency_code",
  "current_session",
  "description",
  "exchange",
  "format",
  "fractional",
  "is_tradable",
  "language",
  "local_description",
  "logoid",
  "lp",
  "lp_time",
  "minmov",
  "minmove2",
  "original_name",
  "pricescale",
  "pro_name",
  "short_name",
  "type",
  "update_mode",
  "volume",
];

const TV_WS_WAIT_MS = 10_000;

type TvWsQuote = {
  price: number;
  prevClose: number | null;
  currency: string;
  companyName: string;
  barDate: string | null;
};

function tvWsFrame(payload: unknown): string {
  const s = typeof payload === "string" ? payload : JSON.stringify(payload);
  return `~m~${s.length}~m~${s}`;
}

function tvWsParseFrames(data: string): string[] {
  const out: string[] = [];
  const re = /~m~(\d+)~m~/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(data)) !== null) {
    const len = parseInt(m[1] as string, 10);
    const start = re.lastIndex;
    out.push(data.slice(start, start + len));
    re.lastIndex = start + len;
  }
  return out;
}

async function fetchTvWsSnapshot(
  symbols: string[],
  barDateOf: (updateTime: number | null) => string | null,
): Promise<Map<string, TvWsQuote>> {
  const got = new Map<string, TvWsQuote>();
  if (symbols.length === 0) return got;
  await new Promise<void>((resolve) => {
    const qs = `qs_${Math.random().toString(36).slice(2, 14)}`;
    let settled = false;
    let ws: WebSocket | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {

      }
      resolve();
    };
    const timer = setTimeout(finish, TV_WS_WAIT_MS);
    try {


      ws = new WebSocket("wss://data.tradingview.com/socket.io/websocket", {
        headers: { Origin: "https://www.tradingview.com", "User-Agent": "Mozilla/5.0" },

      } as any);
    } catch {
      finish();
      return;
    }
    ws.addEventListener("open", () => {
      try {
        ws?.send(tvWsFrame({ m: "set_auth_token", p: ["unauthorized_user_token"] }));
        ws?.send(tvWsFrame({ m: "quote_create_session", p: [qs] }));
        ws?.send(tvWsFrame({ m: "quote_set_fields", p: [qs, ...TV_WS_FIELDS] }));
        ws?.send(tvWsFrame({ m: "quote_add_symbols", p: [qs, ...symbols] }));
      } catch {
        finish();
      }
    });
    ws.addEventListener("message", (ev: MessageEvent) => {
      for (const payload of tvWsParseFrames(String(ev.data))) {


        if (payload.startsWith("~h~")) {
          try {
            ws?.send(tvWsFrame(payload));
          } catch {

          }
          continue;
        }
        let msg: { m?: string; p?: unknown[] } | null = null;
        try {
          msg = JSON.parse(payload) as { m?: string; p?: unknown[] };
        } catch {
          continue;
        }
        if (!msg || msg.m !== "qsd") continue;
        const body = (msg.p?.[1] ?? null) as {
          n?: string;
          s?: string;
          v?: Record<string, unknown>;
        } | null;
        if (!body || body.s !== "ok" || !body.n || !body.v) continue;


        if (got.has(body.n)) continue;
        const v = body.v;
        const lp = typeof v.lp === "number" ? v.lp : null;
        if (lp === null) continue;
        const ch = typeof v.ch === "number" ? v.ch : null;
        got.set(body.n, {
          price: lp,
          prevClose: ch !== null ? lp - ch : null,
          currency: typeof v.currency_code === "string" ? v.currency_code : "",
          companyName: typeof v.description === "string" ? v.description : "",
          barDate: barDateOf(typeof v.lp_time === "number" ? v.lp_time : null),
        });
        if (got.size >= symbols.length) finish();
      }
    });
    ws.addEventListener("error", finish);
    ws.addEventListener("close", finish);
  });
  return got;
}


async function refreshPricesCore(
  st: LoadedState,
  localDate?: string,
): Promise<{ updated: number; changed: number; errors: string[]; fxUpdated: number }> {
  const eng = engineOf(st);
  const items = eng.getPriceItems();

  const refByMic = new Map<string, { prefix: string; slug: string }>();
  for (const r of st.refTable) {
    const countryU = (r.country || "").toUpperCase();
    refByMic.set(r.mic, {
      prefix: (r.prefix_tradingview || "").trim(),
      slug: SCANNER_SLUGS[countryU] || countryU.toLowerCase().replace(/ /g, ""),
    });
  }
  const groups = new Map<string, Map<string, { key: string }>>();
  const errors: string[] = [];
  for (const it of items) {
    const ref = refByMic.get(it.mic);
    if (!ref || !ref.prefix) {
      errors.push(`${it.key}: MIC ${it.mic} has no TradingView prefix in the reference table`);
      continue;
    }
    const t = it.ticker.toUpperCase();
    const sym = t.startsWith(ref.prefix.toUpperCase()) ? t : ref.prefix + t;
    if (!groups.has(ref.slug)) groups.set(ref.slug, new Map());
    (groups.get(ref.slug) as Map<string, { key: string }>).set(sym, { key: it.key });
  }

  const now = new Date().toISOString();
  const jakartaDateFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const priceDate = localDate || jakartaDateFmt.format(new Date());


  const barDateOf = (updateTime: number | null): string | null => {
    if (updateTime === null || !(updateTime > 0)) return null;
    const ms = updateTime > 1e11 ? updateTime : updateTime * 1000;
    const formatted = jakartaDateFmt.format(new Date(ms));
    return /^\d{4}-\d{2}-\d{2}$/.test(formatted) ? formatted : null;
  };
  let updated = 0;


  let changed = 0;


  const allSyms: { sym: string; key: string }[] = [];
  for (const symMap of groups.values()) {
    for (const [sym, meta] of symMap.entries()) allSyms.push({ sym, key: meta.key });
  }
  const wsPrices = await fetchTvWsSnapshot(
    allSyms.map((x) => x.sym),
    barDateOf,
  );
  const wsDone = new Set<string>();
  for (const { sym, key } of allSyms) {
    const q = wsPrices.get(sym);
    if (!q) continue;
    const prevPrice = st.prices[key]?.price;
    if (prevPrice === undefined || prevPrice !== q.price) changed++;
    st.prices[key] = {
      price: q.price,
      prevClose: q.prevClose,
      currency: q.currency,
      companyName: q.companyName,
      priceDate: q.barDate ?? priceDate,
      timestamp: now,
      source: "tradingview-ws",
      tvSymbol: sym,
    };
    wsDone.add(sym);
    updated++;
  }


  for (const [slug, symMap] of groups.entries()) {
    const syms = [...symMap.keys()].filter((s) => !wsDone.has(s));
    for (let i = 0; i < syms.length; i += 200) {
      const batch = syms.slice(i, i + 200);
      try {
        const res = await fetchWithTimeout(`https://scanner.tradingview.com/${slug}/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
          body: JSON.stringify({
            symbols: { query: { types: [] }, tickers: batch },
            columns: ["name", "description", "close", "change_abs", "currency", "update_time"],
            range: [0, batch.length],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          data?: { s: string; d: (string | number | null)[] }[];
        };
        const found = new Map<
          string,
          { price: number; prevClose: number | null; currency: string; companyName: string; barDate: string | null }
        >();
        for (const item of json.data || []) {
          const d = item.d || [];
          const close = typeof d[2] === "number" ? d[2] : null;
          const chg = typeof d[3] === "number" ? d[3] : null;
          if (close === null) continue;
          found.set(item.s, {
            price: close,
            prevClose: chg !== null ? close - chg : null,
            currency: typeof d[4] === "string" ? d[4] : "",
            companyName: typeof d[1] === "string" ? d[1] : "",
            barDate: barDateOf(typeof d[5] === "number" ? d[5] : null),
          });
        }
        for (const sym of batch) {
          const meta = symMap.get(sym) as { key: string };
          const d = found.get(sym);
          if (d) {
            const prevPrice = st.prices[meta.key]?.price;
            if (prevPrice === undefined || prevPrice !== d.price) changed++;
            st.prices[meta.key] = {
              price: d.price,
              prevClose: d.prevClose,
              currency: d.currency,
              companyName: d.companyName,
              priceDate: d.barDate ?? priceDate,
              timestamp: now,
              source: "tradingview",
              tvSymbol: sym,
            };
            updated++;
          } else {
            errors.push(`${sym} has no data on TradingView`);
          }
        }
      } catch (e) {
        errors.push(`TradingView (${slug}) failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  let fxUpdated = 0;
  try {
    fxUpdated = await refreshFxInto(st);
  } catch {
    fxUpdated = 0;
  }
  return { updated, changed, errors, fxUpdated };
}

const FX_FEED_URLS = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/idr.json",
  "https://latest.currency-api.pages.dev/v1/currencies/idr.json",
] as const;

async function fetchFxFeed(): Promise<Record<string, number>> {
  let lastErr: unknown = new Error("FX feed unavailable");
  for (const url of FX_FEED_URLS) {
    try {
      const res = await fetchWithTimeout(url, {}, 10_000);
      if (!res.ok) throw new Error(`FX feed HTTP ${res.status}`);
      const json = (await res.json()) as { idr?: unknown };
      const raw = json.idr;
      if (!raw || typeof raw !== "object") throw new Error("FX feed returned an unexpected shape.");
      const per = raw as Record<string, unknown>;
      const usd = per["usd"];

      if (typeof usd !== "number" || !(usd > 0)) throw new Error("FX feed has no usable USD rate.");
      const clean: Record<string, number> = {};
      for (const [k, v] of Object.entries(per)) {
        if (typeof v === "number" && Number.isFinite(v) && v > 0) clean[k] = v;
      }
      return clean;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function refreshFxInto(st: LoadedState): Promise<number> {
  const per = await fetchFxFeed();
  const wanted = new Set<string>([
    ...Object.keys(st.fxToIDR),
    ...st.refTable.map((r) => r.currency).filter(Boolean),
    ...st.trades.map((t) => t.currency || "").filter(Boolean),
  ]);
  let updated = 0;
  for (const ccy of wanted) {
    if (ccy === "IDR") {
      st.fxToIDR["IDR"] = 1;
      continue;
    }
    const v = per[ccy.toLowerCase()];
    if (typeof v === "number" && v > 0) {
      st.fxToIDR[ccy] = 1 / v;
      updated++;
    }
  }


  const usdRate = st.fxToIDR["USD"];
  if (usdRate && usdRate > 0) {
    for (const s of STABLECOINS) {
      if (st.fxToIDR[s] !== usdRate) {
        st.fxToIDR[s] = usdRate;
        updated++;
      }
    }
  }
  st.fxMeta = { source: "currency-api (jsdelivr)", updatedAt: new Date().toISOString() };
  return updated;
}

function validProfileName(name: string): string {
  const n = name.trim();
  if (!n || n.length > 40) throw new Error("Profile name must be 1–40 characters.");
  if (n !== name) throw new Error("Profile name cannot start or end with a space.");


  if (n.startsWith(".") || n.includes("/") || n.includes("\\")) {
    throw new Error("Profile name contains invalid characters.");
  }
  if (/[\u0000-\u001f]/.test(n)) throw new Error("Profile name contains invalid characters.");
  return n;
}
