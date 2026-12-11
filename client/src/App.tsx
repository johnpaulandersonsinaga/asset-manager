import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
useEffect,
useLayoutEffect,
useMemo,
useRef,
useState,
type KeyboardEvent as ReactKeyboardEvent,
type PointerEvent as ReactPointerEvent,
type ReactNode,
} from "react";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { currencySymbolFor, formatPct, formatValue, localDateKey, type SnapshotRow } from "../../server/src/engine";
import { JournalProvider, useJournal, useMoney, type SeriesPt } from "./journal";
import { TradeForm, TransactionsView } from "./Transactions";
import { SettingsView } from "./Settings";
import { benchmarkDef } from "./benchmark";
import { PeriodBucketer, lttbIndices, resolutionForSpan, type Resolution } from "./chartSeries";
import { headerBarStyle, useHeaderSettings } from "./headerColors";
import { Collapse, PageHead, usePanelToggle } from "./PageHead";
import { shellVars, useShellSettings } from "./shellStyle";
import { tableVars, useTableSettings } from "./tableStyle";
import { AshfallField } from "./AshfallField";
import { SnowfallField } from "./SnowfallField";
import { useBackgroundSync } from "./background";
import {
fmtQtyInUnit,
fmtShares,
isLotUnit,
qtyInUnitValue,
unitWord,
usePurchaseUnit,
type PurchaseUnitSetting,
} from "./purchaseUnit";
import {
ConfirmDialog,
Field,
IconChev,
IconClose,
IconDownload,
IconEye,
IconEyeOff,
IconGrip,
IconFileClock,
IconHome,
IconList,
IconPlus,
IconPrint,
IconSearch,
IconSettings,
IconMoreVertical,
Modal,
Notice,
inputCls,
inputStyle,
printReport,
RefreshLoader,
} from "./ui";

const FIELDS = actionFields<typeof Actions>();

const pct1 = (n: number) => `${n >= 0 ? "+" : "-"}${formatValue(Math.abs(n))}%`;

const pct2 = (n: number) =>
  `${n >= 0 ? "+" : "-"}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;


const pnlCls = (n: number | null | undefined): string =>
  n === null || n === undefined || n === 0 ? "" : n > 0 ? "pos" : "neg";

const pnlClsHero = (n: number | null | undefined): string =>
  n === null || n === undefined || n === 0 ? "" : n > 0 ? "up" : "down";
const cleanName = (n: string) => n.replace(/^PT\s+/i, "").replace(/\s+Tbk\.?$/i, "");

type View = "home" | "portfolio" | "transactions" | "settings";

function scrollPageToTop() {
  const scroller = document.querySelector<HTMLElement>("[data-generated-space-root]");
  if (scroller) scroller.scrollTop = 0;
  window.scrollTo(0, 0);
  const doc = document.documentElement;
  if (doc) doc.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
}

const NAV: { id: View; label: string; Icon: (p: { size?: number }) => ReactNode }[] = [
  { id: "home", label: "Home", Icon: IconHome },
  { id: "portfolio", label: "Portfolio", Icon: IconList },
  { id: "transactions", label: "Transactions", Icon: IconFileClock },
  { id: "settings", label: "Settings", Icon: IconSettings },
];

export function App() {
  return (
    <JournalProvider>
      <Shell />
    </JournalProvider>
  );
}

function Shell() {
  const { data, snap, isLoading, isError, refetch, refreshRealized } = useJournal();
  const queryClient = useQueryClient();


  useBackgroundSync();


  const tableSettings = useTableSettings();
  const [view, setView] = useState<View>("home");
  useLayoutEffect(() => {
    scrollPageToTop();
  }, [view]);
  const [addOpen, setAddOpen] = useState(false);
  const [txFocus, setTxFocus] = useState("");

  const demoMutation = useMutation({
    mutationFn: async () => await api.installDemoProfile({}),
    onSuccess: () => refetch(),
    onError: () => {},
  });

  const goTx = (t: string) => {
    setTxFocus(t);
    setView("transactions");
  };

  // Manual navigation is a fresh start: a ticker focus set by goTx applies
  // only to that one jump into Transactions. Without clearing it here, the
  // focus survived in Shell state and re-filtered the list every time the
  // user came back to Transactions via the bottom nav.
  const navigate = (v: View) => {
    setTxFocus("");
    setView(v);
  };

  const ready = !!data && data.seeded;


  const PRICE_INTERVAL_MIN_MS = 5 * 60_000;
  const PRICE_INTERVAL_MAX_MS = 60 * 60_000;
  const PRICE_INTERVAL_GROWTH = 1.5;
  const priceIntervalRef = useRef(PRICE_INTERVAL_MIN_MS);

  const refreshMutation = useMutation({
    mutationFn: async () => await api.refreshPrices({ localDate: localDateKey() }),
    onSuccess: (data) => {


      if (data.changed > 0) {
        priceIntervalRef.current = PRICE_INTERVAL_MIN_MS;
      } else if (data.updated > 0) {
        priceIntervalRef.current = Math.min(
          priceIntervalRef.current * PRICE_INTERVAL_GROWTH,
          PRICE_INTERVAL_MAX_MS,
        );
      }


      refetch();
    },


    onError: () => {},
  });


  const logoSyncMutation = useMutation({
    mutationFn: async () => await api.syncCompanyLogos({}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["companyLogo"] });
      void queryClient.invalidateQueries({ queryKey: ["state"] });
    },


    onError: () => {},
  });


  const onManualRefresh = () => {
    refreshRealized();
    refreshMutation.mutate();
    if (!logoSyncMutation.isPending) logoSyncMutation.mutate();
  };

  const readyRef = useRef(ready);
  readyRef.current = ready;
  const cycleStartedRef = useRef(0);


  const lastCycleRef = useRef(Date.now());
  const cycleRef = useRef<() => void>(() => {});
  cycleRef.current = () => {
    if (!readyRef.current) return;
    if (
      refreshMutation.isPending &&
      Date.now() - cycleStartedRef.current < 90_000
    ) {
      return;
    }
    cycleStartedRef.current = Date.now();
    lastCycleRef.current = Date.now();
    refreshMutation.mutate();
  };
  useEffect(() => {


    const id = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastCycleRef.current >= priceIntervalRef.current
      ) {
        cycleRef.current();
      }
    }, 30_000);
    const onVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastCycleRef.current >= priceIntervalRef.current
      ) {
        cycleRef.current();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);


  const initialRefreshRef = useRef(false);
  useEffect(() => {
    if (initialRefreshRef.current || !snap) return;
    if (!snap.lastTs) {
      initialRefreshRef.current = true;
      cycleRef.current();
    }
  }, [snap]);


  const preloadedLogosRef = useRef<Set<string>>(new Set());
  const queuedLogosRef = useRef<Set<string>>(new Set());
  const stateLogos = data?.logos;
  useEffect(() => {
    if (!stateLogos || !data) return;
    const symbolOf = (ticker: string, mic: string): string | null => {
      const ref = data.refTable.find((x) => x.mic === mic);
      const prefix = (ref?.prefix_tradingview || "").trim();
      if (!prefix) return null;
      const t = ticker.toUpperCase();
      return t.startsWith(prefix.toUpperCase()) ? t : prefix + t;
    };
    const ordered: string[] = [];
    const seen = new Set<string>();
    const push = (url: string | null | undefined) => {
      if (url && !seen.has(url)) {
        seen.add(url);
        ordered.push(url);
      }
    };
    if (snap) {
      const ranked = snap.rows
        .filter((r) => !r.deriv && r.status !== "DELISTED" && r.value !== null && r.cost > 0)
        .map((r) => ({ r, p: ((r.value as number) - r.cost) / r.cost }))
        .sort((a, b) => b.p - a.p);


      const best5 = ranked.slice(0, 5);
      const worst5 = ranked.slice(-5).reverse();
      for (let i = 0; i < 5; i++) {
        for (const entry of [best5[i], worst5[i]]) {
          if (!entry) continue;
          const s = symbolOf(entry.r.ticker, entry.r.mic);
          if (s) push(stateLogos[s]);
        }
      }
      const byValue = [...snap.rows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
      for (const r of byValue) {
        const s = symbolOf(r.ticker, r.mic);
        if (s) push(stateLogos[s]);
      }
    }
    for (const url of Object.values(stateLogos)) push(url);
    const fresh = ordered.filter(
      (u) => !preloadedLogosRef.current.has(u) && !queuedLogosRef.current.has(u),
    );
    if (!fresh.length) return;
    fresh.forEach((u) => queuedLogosRef.current.add(u));
    let idx = 0;
    const worker = async () => {
      while (idx < fresh.length) {
        const url = fresh[idx++];
        if (!url) continue;
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            preloadedLogosRef.current.add(url);
            resolve();
          };
          img.onerror = () => {
            queuedLogosRef.current.delete(url);
            resolve();
          };
          img.src = url;
        });
      }
    };
    void Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  }, [stateLogos, snap, data]);

  return (
    <div id="app" style={tableVars(tableSettings)}>
      {}
      <AshfallField />
      <SnowfallField />
      {isLoading && (
        <div className="stack" style={{ paddingTop: 60 }}>
          <div className="sk" style={{ height: 200 }} />
          <div className="sk" style={{ height: 160 }} />
        </div>
      )}
      {isError && (
        <div className="state">
          <h2>Could not load the journal.</h2>
          <button type="button" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}
      {data && !data.seeded && (
        <div className="state card" style={{ margin: "60px 16px" }}>
          <h2>Asset Manager</h2>
          <p style={{ fontSize: ".86rem" }}>
            This app starts empty. Install the bundled Demo journal (306 fictional trades)
            to explore it with sample data, or add your own trades to begin.
          </p>
          {demoMutation.isError && (
            <Notice
              key={demoMutation.failureCount}
              text={demoMutation.error instanceof Error ? demoMutation.error.message : "Import failed."}
              kind="error"
            />
          )}
          <button type="button" disabled={demoMutation.isPending} onClick={() => demoMutation.mutate()}>
            {demoMutation.isPending ? "Loading…" : "Install Demo journal"}
          </button>
        </div>
      )}
      {ready && (
        <>
          <main>
            {view === "home" && (
              <HomeView
                goTx={goTx}
                onManualRefresh={onManualRefresh}
                refreshing={refreshMutation.isPending}
              />
            )}
            {view === "portfolio" && <PortfolioView goTx={goTx} />}
            {view === "transactions" && <TransactionsView key={txFocus} focus={txFocus} />}
            {view === "settings" && <SettingsView />}
          </main>
          <BottomNav view={view} setView={navigate} onAdd={() => setAddOpen(true)} />
          {addOpen && <TradeForm onClose={() => setAddOpen(false)} />}
        </>
      )}
    </div>
  );
}


function BottomNav({
  view,
  setView,
  onAdd,
}: {
  view: View;
  setView: (v: View) => void;
  onAdd: () => void;
}) {
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [hl, setHl] = useState<{ x: number; w: number; h: number; y: number } | null>(null);
  const [anim, setAnim] = useState(false);


  const shellSettings = useShellSettings();

  useLayoutEffect(() => {
    const place = () => {
      const b = btnRefs.current[view];
      if (!b) return;
      setHl({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight });
    };
    place();
    const t = window.setTimeout(() => setAnim(true), 50);
    window.addEventListener("resize", place);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", place);
    };
  }, [view]);

  return (
    <nav className="nav" aria-label="Main" style={shellVars(shellSettings)}>
      <div className="nav-shell">
        <div className="nav-in">
          {hl && (
            <span
              className="nav-hl"
              style={{
                width: hl.w,
                height: hl.h,
                transform: `translate(${hl.x}px, ${hl.y}px)`,
                transition: anim ? undefined : "none",
              }}
            />
          )}
          {NAV.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-current={view === id ? "page" : undefined}
              className={view === id ? "on" : ""}
              ref={(el) => {
                btnRefs.current[id] = el;
              }}
              onClick={() => {
                setView(id);
                scrollPageToTop();
              }}
            >
              <Icon size={22} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="nav-add" aria-label="Add transaction" onClick={onAdd}>
        <IconPlus size={28} />
      </button>
    </nav>
  );
}


type PanelId = "chart" | "overview" | "performers" | "allocation";
const PANEL_ORDER_DEFAULT: PanelId[] = ["chart", "performers", "overview", "allocation"];

const RANGES: [string, number | null][] = [
  ["1W", 7],
  ["1M", 30],
  ["3M", 91],
  ["6M", 182],
  ["1Y", 365],
  ["ALL", null],
];

function PerfChart({ series }: { series: SeriesPt[] | null }) {
  const { benchmarkId, benchmarkPoints } = useJournal();
  const [range, setRange] = useState("ALL");
  const [hover, setHover] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const [chartPx, setChartPx] = useState(0);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setChartPx(el.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const lttbThreshold =
    chartPx > 0
      ? Math.min(1000, Math.max(600, Math.round(chartPx * (window.devicePixelRatio || 1))))
      : 1000;

  const benchDef = benchmarkDef(benchmarkId);
  const benchOn = !!benchDef;

  const rawPts = useMemo(() => {
    if (!series || !series.length) return [];
    const days = RANGES.find((r) => r[0] === range)?.[1];
    if (!days) return series;
    const lastPt = series[series.length - 1];
    if (!lastPt) return [];
    const last = new Date(lastPt.d + "T00:00:00Z").getTime();
    const cut = last - days * 86400000;
    const f = series.filter((p) => new Date(p.d + "T00:00:00Z").getTime() >= cut);
    return f.length >= 2 ? f : series.slice(-2);
  }, [series, range]);

  const resolution: Resolution = useMemo(() => {
    const days = RANGES.find((r) => r[0] === range)?.[1];
    if (days) return "daily";
    const first = rawPts[0];
    const last = rawPts[rawPts.length - 1];
    if (!first || !last) return "daily";
    const spanDays =
      (new Date(`${last.d}T00:00:00Z`).getTime() - new Date(`${first.d}T00:00:00Z`).getTime()) /
      86400000;
    return resolutionForSpan(spanDays);
  }, [rawPts, range]);

  const aggCacheRef = useRef<{ sig: string; src: SeriesPt[]; bucketer: PeriodBucketer } | null>(
    null,
  );
  const aggPts = useMemo(() => {
    if (resolution === "daily" || rawPts.length < 2) return rawPts;
    const sig = `${resolution}|${rawPts[0]?.d ?? ""}`;
    const cache = aggCacheRef.current;
    const isAppend =
      cache !== null &&
      cache.sig === sig &&
      rawPts.length >= cache.src.length &&
      cache.src.every((p, i) => {
        const q = rawPts[i];
        return q !== undefined && q.d === p.d && q.v === p.v && q.val === p.val;
      });
    if (cache && isAppend) {
      for (let i = cache.bucketer.fed; i < rawPts.length; i++) {
        const p = rawPts[i];
        if (p) cache.bucketer.push(p);
      }
      cache.src = rawPts;
      return cache.bucketer.points();
    }
    const bucketer = new PeriodBucketer(resolution, true);
    for (const p of rawPts) bucketer.push(p);
    aggCacheRef.current = { sig, src: rawPts, bucketer };
    return bucketer.points();
  }, [rawPts, resolution]);

  const fullPct = useMemo(() => {
    if (!benchOn || !aggPts.length) return null;
    const base = aggPts.find((p) => p.val > 0) ?? aggPts[0];
    if (!base || !(base.val > 0)) return aggPts.map(() => 0);
    const v0 = base.v;
    const denom = base.val;
    return aggPts.map((p) => ((p.v - v0) / denom) * 100);
  }, [aggPts, benchOn]);

  const fullBench = useMemo(() => {
    if (!benchOn || !benchmarkPoints || !benchmarkPoints.length || !aggPts.length) return null;
    const start = aggPts[0]?.d;
    if (!start) return null;
    let base: number | null = null;
    for (const bp of benchmarkPoints) {
      if (bp.d <= start) base = bp.c;
      else break;
    }
    if (base === null) base = benchmarkPoints[0]?.c ?? null;
    if (!base) return null;
    const out: (number | null)[] = [];
    let j = 0;
    let lastC: number | null = null;
    for (const p of aggPts) {
      while (j < benchmarkPoints.length && (benchmarkPoints[j]?.d ?? "") <= p.d) {
        lastC = benchmarkPoints[j]?.c ?? lastC;
        j++;
      }
      out.push(lastC === null ? null : (lastC / base - 1) * 100);
    }
    return out;
  }, [aggPts, benchmarkPoints, benchOn]);

  const sampled = useMemo(() => {
    if (aggPts.length <= lttbThreshold) {
      return { pts: aggPts, pctPts: fullPct, benchPts: fullBench };
    }
    const ys = fullPct ?? aggPts.map((p) => p.v);
    const keep = lttbIndices(ys, lttbThreshold);
    const pick = <T,>(arr: T[]): T[] =>
      keep
        .map((i) => arr[i])
        .filter((x): x is T => x !== undefined);
    return {
      pts: pick(aggPts),
      pctPts: fullPct ? pick(fullPct) : null,
      benchPts: fullBench ? pick(fullBench) : null,
    };
  }, [aggPts, fullPct, fullBench, lttbThreshold]);
  const pts = sampled.pts;
  const pctPts = sampled.pctPts;
  const benchPts = sampled.benchPts;

  const W = 360;
  const H = 130;
  const GUTTER = 30;
  const plotW = benchOn ? W - GUTTER : W;
  const geom = useMemo(() => {
    if (pts.length < 2) return null;
    const pVals = pctPts ?? pts.map((p) => p.v);
    const vs = [...pVals];
    if (benchPts) for (const b of benchPts) if (b !== null) vs.push(b);
    let min = Math.min(...vs);
    let max = Math.max(...vs);
    if (max === min) {
      max += 1;
      min -= 1;
    }
    const pad = (max - min) * 0.12;
    min -= pad;
    max += pad;
    const x = (i: number) => (i / (pts.length - 1)) * plotW;
    const y = (v: number) => H - ((v - min) / (max - min)) * H;
    const line = pVals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const area = `${line} L${plotW},${H} L0,${H} Z`;
    let benchLine: string | null = null;
    if (benchPts) {
      const segs: string[] = [];
      let pen = false;
      benchPts.forEach((b, i) => {
        if (b === null) {
          pen = false;
          return;
        }
        segs.push(`${pen ? "L" : "M"}${x(i).toFixed(1)},${y(b).toFixed(1)}`);
        pen = true;
      });
      benchLine = segs.length ? segs.join(" ") : null;
    }
    const up = (pts[pts.length - 1]?.v ?? 0) >= (pts[0]?.v ?? 0);
    const span = max - min;
    const rawStep = span / 4;
    const mag = 10 ** Math.floor(Math.log10(rawStep));
    const norm = rawStep / mag;
    const step = mag * (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1);
    const tickDec = step >= 1 ? 0 : 1;
    const ticks: number[] = [];
    for (let t = Math.ceil(min / step) * step; t <= max + step * 1e-6; t += step) {
      ticks.push(t === 0 ? 0 : t);
    }
    return { line, area, benchLine, x, y, up, min, max, ticks, tickDec, plotW };
  }, [pts, pctPts, benchPts, plotW]);

  const idx = hover ?? (pts.length ? pts.length - 1 : 0);
  const cur = pts[idx];


  const portPct = pctPts ? (pctPts[idx] ?? null) : null;
  const benchPct = benchPts ? (benchPts[idx] ?? null) : null;
  const portColor = benchOn ? "#0d8a6d" : geom?.up ? "#0d8a6d" : "#be123c";

  const onMove = (clientX: number) => {
    const el = wrapRef.current;
    if (!el || pts.length < 2) return;
    const r = el.getBoundingClientRect();
    const plotPx = r.width * (plotW / W);
    const f = Math.min(1, Math.max(0, (clientX - r.left) / plotPx));
    setHover(Math.round(f * (pts.length - 1)));
  };

  return (
    <section className="card" aria-label="Portfolio performance">
      <div className="card-head">
        <div>
          <h2>Portfolio Performance</h2>
        </div>
      </div>
      <div className="bench-bar">
        {benchOn ? (
          <div className="bench-legend">
            <div className="bench-item">
              <span className="bench-swatch" style={{ background: "#0d8a6d" }} />
              <span className="bench-name">Portfolio</span>
              <span className={"bench-val " + pnlCls(portPct)}>
                {portPct === null ? "—" : pct2(portPct)}
              </span>
            </div>
            <div className="bench-item">
              <span className="bench-swatch" style={{ background: "#7c3aed" }} />
              <span className="bench-name">{benchDef.name}</span>
              <span className={"bench-val " + pnlCls(benchPct)}>
                {benchPct === null ? "—" : pct2(benchPct)}
              </span>
            </div>
          </div>
        ) : (
          <span className="bench-off-label">Benchmark off</span>
        )}
      </div>
      <>
          <div
            className="chart-wrap"
            ref={wrapRef}
            onPointerMove={(e) => onMove(e.clientX)}
            onPointerLeave={() => setHover(null)}
          >
            {geom ? (
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={benchOn ? "Cumulative return versus benchmark chart" : "Total return chart"}>
                <defs>
                  <linearGradient id="pfill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={portColor} stopOpacity=".35" />
                    <stop offset="1" stopColor={portColor} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={geom.area} fill="url(#pfill)" />
                {benchOn &&
                  geom.ticks.map((t) => (
                    <line
                      key={t}
                      x1="0"
                      x2={geom.plotW}
                      y1={geom.y(t)}
                      y2={geom.y(t)}
                      stroke="currentColor"
                      strokeOpacity=".08"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                {benchOn && geom.min < 0 && geom.max > 0 && (
                  <line
                    x1="0"
                    x2={geom.plotW}
                    y1={geom.y(0)}
                    y2={geom.y(0)}
                    stroke="currentColor"
                    strokeOpacity=".35"
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                <path
                  d={geom.line}
                  fill="none"
                  stroke={portColor}
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                {geom.benchLine && (
                  <path
                    d={geom.benchLine}
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {hover !== null && (
                  <line
                    x1={geom.x(hover)}
                    x2={geom.x(hover)}
                    y1="0"
                    y2={H}
                    stroke="currentColor"
                    strokeOpacity=".3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            ) : (
              <div style={{ height: H }} />
            )}
            {benchOn && geom && (
              <>
                {geom.ticks.map((t) => (
                  <span
                    key={t}
                    className="chart-tick"
                    style={{ top: `${(geom.y(t) / H) * 100}%` }}
                  >
                    {`${t.toFixed(geom.tickDec)}%`}
                  </span>
                ))}
              </>
            )}
          </div>
          {benchOn && benchmarkPoints !== null && benchmarkPoints.length === 0 && (
            <div className="bench-note">Benchmark data unavailable right now.</div>
          )}
          {benchOn && benchmarkPoints === null && series && (
            <div className="bench-note">Loading benchmark…</div>
          )}
          <div className="chart-readout">
            {!series ? (
              "Calculating history…"
            ) : pts.length ? (
              <>
                <span>{pts[0]?.d}</span>
                {hover !== null && cur && <span className="chart-readout-cur">{cur.d}</span>}
                <span>{localDateKey()}</span>
              </>
            ) : (
              "No history yet"
            )}
          </div>
          <div className="ranges" role="group" aria-label="Range">
            {RANGES.map(([k]) => (
              <button key={k} type="button" className={range === k ? "on" : ""} onClick={() => setRange(k)}>
                {k}
              </button>
            ))}
          </div>
      </>
    </section>
  );
}

function HomeView({
  goTx,
  onManualRefresh,
  refreshing,
}: {
  goTx: (t: string) => void;
  onManualRefresh: () => void;
  refreshing: boolean;
}) {
  const { data, snap, hide, setHide, engine, realizedSeries } = useJournal();
  const { money0, moneyCompact, sym } = useMoney();
  const purchaseUnit = usePurchaseUnit();


  const headerSettings = useHeaderSettings();
  const headerColor = headerSettings.color;
  const [detailOpen, toggleDetail] = usePanelToggle("home");


  const series = realizedSeries;
  const [perfMode, setPerfMode] = useState<"best" | "worst">("best");


  const [openPerf, setOpenPerf] = useState<{ mode: "best" | "worst"; idx: number } | null>(null);


  const [order, setOrder] = useState<PanelId[]>([...PANEL_ORDER_DEFAULT]);
  const orderQuery = useQuery({
    queryKey: ["homePanelOrder"],
    queryFn: async () => await api.getHomePanelOrder({}),
  });
  const appliedOrder = useRef(false);
  useEffect(() => {
    if (appliedOrder.current || !orderQuery.data) return;
    appliedOrder.current = true;
    const saved = orderQuery.data.order.filter((x): x is PanelId =>
      (PANEL_ORDER_DEFAULT as string[]).includes(x),
    );
    if (saved.length === PANEL_ORDER_DEFAULT.length && new Set(saved).size === saved.length) {
      setOrder(saved);
    }
  }, [orderQuery.data]);
  const saveOrderMutation = useMutation({
    mutationFn: async (o: PanelId[]) => await api.saveHomePanelOrder({ order: o }),
    onError: () => {},
  });
  const commitOrder = (next: PanelId[]) => {
    setOrder(next);
    saveOrderMutation.mutate(next);
  };

  const wrapEls = useRef(new Map<PanelId, HTMLDivElement>());
  const [draggingId, setDraggingId] = useState<PanelId | null>(null);
  const dragRef = useRef<{
    id: PanelId;
    startY: number;
    active: boolean;
    timer: number;
    heights: Map<PanelId, number>;
    tops: Map<PanelId, number>;
    from: number;
    to: number;
  } | null>(null);

  const panelRef = (id: PanelId) => (el: HTMLDivElement | null) => {
    if (el) wrapEls.current.set(id, el);
    else wrapEls.current.delete(id);
  };

  const onGripDown = (e: ReactPointerEvent<HTMLButtonElement>, id: PanelId) => {
    if (e.button > 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {

    }
    const d = {
      id,
      startY: e.clientY,
      active: false,
      timer: 0,
      heights: new Map<PanelId, number>(),
      tops: new Map<PanelId, number>(),
      from: order.indexOf(id),
      to: order.indexOf(id),
    };
    dragRef.current = d;
    d.timer = window.setTimeout(() => {
      if (dragRef.current !== d) return;
      order.forEach((pid) => {
        const el = wrapEls.current.get(pid);
        if (el) {
          const r = el.getBoundingClientRect();
          d.heights.set(pid, r.height);
          d.tops.set(pid, r.top);
        }
      });
      d.active = true;
      setDraggingId(id);
      try {
        navigator.vibrate?.(10);
      } catch {

      }
    }, 240);
  };

  const onGripMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (!d.active) {
      if (Math.abs(dy) > 10) {
        window.clearTimeout(d.timer);
        dragRef.current = null;
      }
      return;
    }
    const GAP = 12;
    const el = wrapEls.current.get(d.id);
    if (el) el.style.transform = `translateY(${dy}px)`;
    const dragH = d.heights.get(d.id) ?? 0;
    const center = (d.tops.get(d.id) ?? 0) + dy + dragH / 2;
    const firstId = order[0];
    let slotTop = firstId ? (d.tops.get(firstId) ?? 0) : 0;
    let to = order.length - 1;
    for (let i = 0; i < order.length; i++) {
      const pid = order[i];
      if (!pid) continue;
      const h = d.heights.get(pid) ?? 0;
      if (center < slotTop + h / 2) {
        to = i;
        break;
      }
      slotTop += h + GAP;
    }
    d.to = to;
    const shiftH = dragH + GAP;
    order.forEach((pid, i) => {
      if (pid === d.id) return;
      const sib = wrapEls.current.get(pid);
      if (!sib) return;
      let shift = 0;
      if (d.from < to && i > d.from && i <= to) shift = -shiftH;
      else if (to < d.from && i >= to && i < d.from) shift = shiftH;
      sib.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  };

  const onGripUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    window.clearTimeout(d.timer);
    if (!d.active) return;
    setDraggingId(null);
    wrapEls.current.forEach((el) => {
      el.style.transform = "";
    });
    if (d.to !== d.from) {
      const next = [...order];
      const [moved] = next.splice(d.from, 1);
      if (moved) {
        next.splice(d.to, 0, moved);
        commitOrder(next);
      }
    }
  };

  const onGripKey = (e: ReactKeyboardEvent<HTMLButtonElement>, id: PanelId) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const i = order.indexOf(id);
    const j = e.key === "ArrowUp" ? i - 1 : i + 1;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    const a = next[i];
    const b = next[j];
    if (a && b) {
      next[i] = b;
      next[j] = a;
      commitOrder(next);
    }
  };

  const gripBtn = (id: PanelId, label: string) => (
    <button
      type="button"
      className="panel-grip"
      aria-label={`Reorder ${label} panel: press and hold, then drag up or down`}
      onPointerDown={(e) => onGripDown(e, id)}
      onPointerMove={onGripMove}
      onPointerUp={onGripUp}
      onPointerCancel={onGripUp}
      onKeyDown={(e) => onGripKey(e, id)}
    >
      <IconGrip size={18} />
    </button>
  );


  const perfLists = useMemo(() => {
    type PerfEntry = { r: SnapshotRow; p: number; abs: number };
    const empty: { best: PerfEntry[]; worst: PerfEntry[] } = { best: [], worst: [] };
    if (!snap) return empty;
    const rows: PerfEntry[] = snap.rows
      .filter((r) => !r.deriv && r.status !== "DELISTED" && r.value !== null && r.cost > 0)
      .map((r) => ({
        r,
        p: (((r.value as number) - r.cost) / r.cost) * 100,
        abs: (r.value as number) - r.cost,
      }));
    const desc = [...rows].sort((a, b) => b.p - a.p);
    return { best: desc.slice(0, 5), worst: desc.slice(-5).reverse() };
  }, [snap]);

  if (!data || !snap || !engine) return null;


  const perfList = (mode: "best" | "worst") => {
    const list = perfLists[mode];
    return (
      <div className="perf-list" hidden={perfMode !== mode}>
        {list.length === 0 && <div className="empty">No open positions to rank.</div>}
        {list.map(({ r, p, abs }, i) => {
          const open = openPerf?.mode === mode && openPerf.idx === i;
          return (
            <div key={r.ticker + r.mic} className={"perf-item" + (open ? " open" : "")}>
              <button
                type="button"
                className="perf-row"
                aria-expanded={open}
                onClick={() => setOpenPerf(open ? null : { mode, idx: i })}
              >
                <LogoAvatar ticker={r.ticker} mic={r.mic} name={r.name} className="perf-avatar" />
                <span className="nm">
                  <div className="tk">{r.ticker}</div>
                  <div className="co">{cleanName(r.name)}</div>
                </span>
                <span className={"chip-delta " + pnlCls(p)}>{pct1(p)}</span>
                <span className="chev">
                  <IconChev />
                </span>
              </button>
              {open && (
                <div className="perf-detail">
                  <div>
                    <div className="k">Quantity ({unitWord(purchaseUnit)})</div>
                    <div className="v tnum">
                      {r.crypto
                        ? formatValue(r.qty)
                        : fmtQtyInUnit(r.qty, purchaseUnit)}
                    </div>
                  </div>
                  <div>
                    <div className="k">Avg Buy Price</div>
                    <div className="v tnum">{hide ? money0(r.avg) : sym + fmtPriceCompact(r.avg)}</div>
                  </div>
                  <div>
                    <div className="k">Current Value</div>
                    <div className="v tnum">{moneyCompact(r.value)}</div>
                  </div>
                  <div>
                    <div className="k">Gain/Loss</div>
                    <div className={"v tnum " + pnlCls(abs)}>{moneyCompact(abs)}</div>
                  </div>
                  <div style={{ gridColumn: "1 / -1", display: "flex", gap: 14 }}>
                    <button type="button" className="linklike" onClick={() => goTx(r.ticker)}>
                      View trades →
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const unreal = snap.mv - snap.cost;
  const equity = snap.cash + snap.mv;
  const ret = snap.returnOnDeposits;
  const deposits = snap.grossDeposits;
  const withdrawals = snap.grossWithdrawals;
  const netCashFlow = snap.netContrib;
  const allocParts: [string, number, string][] = [
    ["Stocks", snap.allocStocks, "c-stock"],
    ["Crypto", snap.allocCrypto, "c-crypto"],
    ["Cash", snap.allocCash, "c-cash"],
    ["Other", snap.allocOther, "c-other"],
  ];
  const lastTs = snap.lastTs ? new Date(snap.lastTs) : null;
  const stale = lastTs ? Date.now() - lastTs.getTime() > 86400000 * 2 : false;

  return (
    <div>
      <section
        className={"hero hero-toggle" + (detailOpen ? "" : " hero-closed") + (headerColor ? " flat" : "")}
        style={headerBarStyle(headerSettings)}
        aria-label="Account summary"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          toggleDetail();
        }}
      >
        <Collapse id="home-equity-details" open={detailOpen}>
        <div className="hero-main">
          <div className="hero-label-row">
            <div className="hero-label">
              Total Equity
              <button
                type="button"
                className="hero-eye"
                aria-label={hide ? "Show values" : "Hide values"}
                onClick={() => setHide(!hide)}
              >
                {hide ? <IconEyeOff /> : <IconEye />}
              </button>
            </div>
            {}
            <button
              type="button"
              id="refreshBtn"
              className="hero-refresh"
              aria-label="Refresh prices"
              aria-busy={refreshing}
              onClick={() => {
                if (!refreshing) onManualRefresh();
              }}
            >
              <RefreshLoader animating={refreshing} />
            </button>
          </div>
        <div className="hero-value tnum">
          {moneyCompact(equity)}
          {snap.missing > 0 && !hide ? " +?" : ""}
        </div>
        {ret !== null && (
          <div className="hero-return">
            <b className={pnlClsHero(ret)}>
              {ret > 0 ? "↗" : ret < 0 ? "↘" : "→"} {formatPct(ret)}
            </b>
            <span title="Total P&L ÷ total deposits">All-time return</span>
            {snap.irr !== null && <span>· XIRR {formatPct(snap.irr)}</span>}
          </div>
        )}
        <div className="hero-stats-box">
          <div className="hero-trio">
            <div>
              <div className="k">Cash Balance</div>
              <div className="v tnum">{moneyCompact(snap.cash)}</div>
            </div>
            <div>
              <div className="k">Invested Capital</div>
              <div className="v tnum">{moneyCompact(snap.cost)}</div>
            </div>
            <div>
              <div className="k">Market Value</div>
              <div className="v tnum">{moneyCompact(snap.mv)}</div>
            </div>
          </div>
          <div className="hero-trio">
            <div>
              <div className="k">Realized P&amp;L</div>
              <div className={"v tnum " + pnlClsHero(snap.realized)}>{moneyCompact(snap.realized)}</div>
            </div>
            <div>
              <div className="k">Unrealized P&amp;L</div>
              <div className={"v tnum " + pnlClsHero(unreal)}>{moneyCompact(unreal)}</div>
            </div>
            <div>
              <div className="k">Today's P&amp;L</div>
              {hide ? (
                <div className="v tnum">******</div>
              ) : snap.todayPnlCount === 0 ? (
                <div className="v tnum">—</div>
              ) : (
                <div className={"v tnum " + pnlClsHero(snap.todayPnl)}>
                  {snap.todayPnl > 0 ? "+" : ""}
                  {moneyCompact(snap.todayPnl)}
                </div>
              )}
            </div>
          </div>
          <div className="hero-trio">
            <div>
              <div className="k">Deposit</div>
              <div className="v tnum">{moneyCompact(deposits)}</div>
            </div>
            <div>
              <div className="k">Withdrawal</div>
              <div className="v tnum">{moneyCompact(withdrawals)}</div>
            </div>
            <div>
              <div className="k">Net Cash Flow</div>
              <div className={"v tnum " + pnlClsHero(netCashFlow)}>{moneyCompact(netCashFlow)}</div>
            </div>
          </div>
        </div>
        </div>
        </Collapse>
        <div
          className="hero-strip"
          role="button"
          tabIndex={0}
          aria-expanded={detailOpen}
          aria-controls="home-equity-details"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleDetail();
            }
          }}
        >
          <span className="hero-strip-title">Home</span>
        </div>
      </section>

      <div className="stack">
        <div
          className={"panel-drag" + (draggingId === "chart" ? " dragging" : "")}
          style={{ order: order.indexOf("chart") + 1 }}
          ref={panelRef("chart")}
        >
          <PerfChart series={series} />
          {gripBtn("chart", "Portfolio Performance")}
        </div>

        <div
          className={"panel-drag" + (draggingId === "overview" ? " dragging" : "")}
          style={{ order: order.indexOf("overview") + 1 }}
          ref={panelRef("overview")}
        >
        <section className="card" aria-label="Portfolio overview">
          <h2>Portfolio Overview</h2>
          <div className="ov">
            <div>
              <div className="k">Total Positions</div>
              <div className="n">{snap.rows.filter((r) => r.qty !== 0).length}</div>
            </div>
            <div>
              <div className="k">In Profit</div>
              <div className="n pos">{snap.overviewProfit}</div>
            </div>
            <div>
              <div className="k">In Loss</div>
              <div className="n neg">{snap.overviewLoss}</div>
            </div>
          </div>
        </section>
          {gripBtn("overview", "Portfolio Overview")}
        </div>

        <div
          className={"panel-drag" + (draggingId === "performers" ? " dragging" : "")}
          style={{ order: order.indexOf("performers") + 1 }}
          ref={panelRef("performers")}
        >
        <section className="card tbl-surface" aria-label="Best and worst performers">
          <div className="seg" role="tablist" aria-label="Performers">
            <button type="button" className={perfMode === "best" ? "on" : ""} onClick={() => setPerfMode("best")}>
              Best Performers
            </button>
            <button type="button" className={perfMode === "worst" ? "on" : ""} onClick={() => setPerfMode("worst")}>
              Underperformers
            </button>
          </div>
          {perfList("best")}
          {perfList("worst")}
        </section>
          {gripBtn("performers", "Best and worst performers")}
        </div>

        <div
          className={"panel-drag" + (draggingId === "allocation" ? " dragging" : "")}
          style={{ order: order.indexOf("allocation") + 1 }}
          ref={panelRef("allocation")}
        >
        <section className="card" aria-label="Asset allocation">
          <div className="alloc-head">
            <h2>Asset Allocation</h2>
          </div>
          <div className="bar" role="img" aria-label="Allocation bar">
            {allocParts
              .filter(([, v]) => v > 0)
              .map(([n, v, cls]) => (
                <span key={n} className={cls} style={{ flexGrow: v }} />
              ))}
          </div>
          <div className="legend">
            {allocParts.map(([n, v, cls]) => (
              <span key={n}>
                <i className={"dot " + cls} />
                {n} <b>{formatPct((snap.allocStocks + snap.allocCrypto + snap.allocCash + snap.allocOther) > 0 ? (v / (snap.allocStocks + snap.allocCrypto + snap.allocCash + snap.allocOther)) * 100 : 0).replace(/^\+/, "")}</b>
              </span>
            ))}
          </div>
        </section>
          {gripBtn("allocation", "Asset Allocation")}
        </div>

        {lastTs && (
          <div className={"notice" + (stale ? " warn" : "")} style={{ order: 99 }}>
            Prices as of {lastTs.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </div>
        )}
      </div>
    </div>
  );
}


type SortKey = "ticker" | "invested" | "market" | "pnl";


const fmtNum = (n: number | null | undefined, _maxDp = 0): string => {
  void _maxDp;
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return formatValue(n);
};
const fmtPrice2 = (n: number | null | undefined): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return formatValue(n);
};
const fmtSigned = (n: number): string =>
  (n >= 0 ? "+" : "-") + fmtNum(Math.abs(n), 2);
const fmtCompact = (n: number | null | undefined): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const a = Math.abs(n);
  const scaled = (v: number, suffix: string): string =>
    v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + suffix;
  if (a >= 1e12) return scaled(n / 1e12, "T");
  if (a >= 1e9) return scaled(n / 1e9, "B");
  if (a >= 1e6) return scaled(n / 1e6, "M");
  return fmtNum(n);
};
const fmtPriceCompact = (n: number | null | undefined): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Math.abs(n) >= 1e6 ? fmtCompact(n) : fmtPrice2(n);
};
const fmtSignedCompact = (n: number): string =>
  (n >= 0 ? "+" : "-") + fmtCompact(Math.abs(n));
const fmtPctSigned = (n: number): string =>
  `${n >= 0 ? "+" : "-"}${formatValue(Math.abs(n))}%`;

const quoteSym = (
  refTable: { currency: string; currency_symbol: string }[] | undefined,
  ccy: string,
): string => {
  const hit = refTable?.find((x) => x.currency === ccy);
  const s = currencySymbolFor(ccy, hit?.currency_symbol);
  return s ? s + " " : "";
};

const nativeDiffers = (r: SnapshotRow): boolean =>
  r.price !== null &&
  r.priceBase !== null &&
  r.price !== 0 &&
  Math.abs(r.priceBase - r.price) / Math.abs(r.price) > 1e-9;

const qtyInUnit = (shares: number, setting: PurchaseUnitSetting): string =>
  isLotUnit(setting)
    ? `${fmtQtyInUnit(shares, setting)} Lot`
    : fmtShares(shares);

function PortfolioView({ goTx }: { goTx: (t: string) => void }) {
  const { snap, data, hide } = useJournal();
  const { money0, qty, sym } = useMoney();
  const [toolsOpen, toggleTools] = usePanelToggle("positions");
  const purchaseUnit = usePurchaseUnit();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "ticker", dir: 1 });
  const [toolsMenu, setToolsMenu] = useState<{ x: number; y: number } | null>(null);
  const [detailKey, setDetailKey] = useState<string | null>(null);

  const pnlPct = (r: SnapshotRow) => (r.value !== null && r.cost > 0 ? ((r.value - r.cost) / r.cost) * 100 : null);
  const pnlAmt = (r: SnapshotRow) => (r.value === null ? null : r.value - r.cost);

  const rows = useMemo(() => {
    if (!snap) return [];
    const needle = q.trim().toLowerCase();
    let list = snap.rows.filter((r) => r.qty !== 0 || r.status === "DELISTED");
    if (needle) list = list.filter((r) => r.ticker.toLowerCase().includes(needle) || r.name.toLowerCase().includes(needle));


    const keyOf = (r: SnapshotRow): number =>
      sort.k === "invested" ? r.cost : sort.k === "market" ? (r.value ?? -Infinity) : (pnlAmt(r) ?? -Infinity);
    list = [...list].sort((a, b) => {
      if (sort.k === "ticker") return a.ticker.localeCompare(b.ticker) * sort.dir;
      const ka = keyOf(a);
      const kb = keyOf(b);
      return (ka === kb ? 0 : ka - kb) * sort.dir;
    });
    return list;
  }, [snap, q, sort]);

  const groups: [string, SnapshotRow[]][] = [
    ["Active Positions", rows.filter((r) => !r.status)],
    ["Suspended", rows.filter((r) => r.status === "SUSPENDED")],
    ["Delisted", rows.filter((r) => r.status === "DELISTED")],
  ];

  if (!snap || !data) return null;

  const detailRow = detailKey
    ? snap.rows.find(
        (r) => r.ticker + "|" + r.mic === detailKey && (r.qty !== 0 || r.status === "DELISTED"),
      )
    : undefined;
  if (detailKey && detailRow) {
    return (
      <PositionDetail row={detailRow} onBack={() => setDetailKey(null)} goTx={goTx} />
    );
  }

  const toggleSort = (k: SortKey) =>
    setSort((s) => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: k === "ticker" ? 1 : -1 }));

  const printPositions = () => {
    printReport({
      fileName: "portfolio-positions.html",
      title: "Portfolio positions",
      meta: "All positions",
      head: ["Ticker", "Name", "Exchange", `Qty (${unitWord(purchaseUnit)})`, "Avg Buy Price", "Current Price", "Invested", "Current Value", "Return (%)"],
      rightCols: [3, 4, 5, 6, 7, 8],
      rows: rows.map((r) => {
        const p = pnlPct(r);
        return [
          r.ticker + (r.status ? ` (${r.status})` : ""),
          cleanName(r.name),
          r.mic,
          r.crypto ? qty(r.qty) : fmtQtyInUnit(r.qty, purchaseUnit),
          hide ? money0(r.avg) : sym + fmtPrice2(r.avg),
          hide
            ? money0(r.priceBase)
            : r.priceBase === null
              ? "—"
              : sym +
                fmtPrice2(r.priceBase) +
                (nativeDiffers(r) ? ` (${quoteSym(data.refTable, r.ccy)}${fmtNum(r.price, 2)})` : ""),
          money0(r.cost),
          r.value === null ? "—" : money0(r.value),
          p === null ? "—" : pct1(p),
        ];
      }),
    });
  };

  const exportCsv = () => {
    const head = ["Ticker", "Name", "Exchange", `Qty (${unitWord(purchaseUnit)})`, "Avg Buy Price", "Current Price", "Current Price (Native)", "Native Currency", "Current Value", "Return (%)"];
    const lines = rows.map((r) =>
      [r.ticker, `"${r.name.replace(/"/g, '""')}"`, r.mic, r.crypto ? r.qty : (qtyInUnitValue(r.qty, purchaseUnit) ?? ""), r.avg, r.priceBase ?? "", r.price ?? "", r.ccy, r.value ?? "", pnlPct(r)?.toFixed(2) ?? ""].join(","),
    );
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "positions.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };


  const headCols: { k: SortKey; label: string; sub: string; left?: boolean }[] = [
    { k: "ticker", label: "Ticker", sub: isLotUnit(purchaseUnit) ? "Lot" : "Shares", left: true },
    { k: "invested", label: "Invested", sub: "Avg Buy Price" },
    { k: "market", label: "Current Value", sub: "Current Price" },
    { k: "pnl", label: "Gain/Loss", sub: "Return" },
  ];

  return (
    <div className="pf">
      {}
      <div className="pf-top">
        <PageHead
          title="Active Positions"
          panelId="positions-tools"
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
              placeholder="Search ticker or name..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search positions"
            />
            {q && (
              <button type="button" className="sclear" aria-label="Clear search" onClick={() => setQ("")}>
                <IconClose />
              </button>
            )}
          </label>
          <button
            type="button"
            className="pf-filter-btn"
            aria-label="Download or print positions"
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
        <div className="pf-countbar">{(groups[0]?.[1].length ?? 0)} active positions</div>
        </>
        </PageHead>
      </div>
      {toolsMenu && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 70 }} onClick={() => setToolsMenu(null)} />
          <div className="smenu" role="menu" style={{ left: toolsMenu.x, top: toolsMenu.y }}>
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
                printPositions();
              }}
            >
              <IconPrint /> Print positions
            </button>
          </div>
        </>
      )}

      <div className="stack">
        {rows.length === 0 && <div className="empty">No positions match.</div>}
        {groups.map(([title, list]) =>
          list.length === 0 ? null : (
            <div key={title} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {title !== "Active Positions" && (
                <div className="sec-title">
                  {title} <span className="cnt">{list.length}</span>
                </div>
              )}
              <section className="grp sb tbl-surface" aria-label={title}>
                <div className="sb-head">
                  {headCols.map((c) => (
                    <button
                      key={c.k}
                      type="button"
                      className={"sb-hbtn" + (c.left ? " sb-left" : "")}
                      aria-label={
                        sort.k === c.k
                          ? `Sort by ${c.label}, ${sort.dir === 1 ? "ascending" : "descending"}`
                          : `Sort by ${c.label}`
                      }
                      onClick={() => toggleSort(c.k)}
                    >
                      <span className="sb-h1">{c.label}</span>
                      <span className="sb-h2">{c.sub}</span>
                    </button>
                  ))}
                </div>
                {list.map((r) => {
                  const p = pnlPct(r);
                  const amt = pnlAmt(r);
                  const priceUp = r.priceBase !== null && r.priceBase >= r.avg;
                  return (
                    <button
                      key={r.ticker + "|" + r.mic}
                      type="button"
                      className="sb-row"
                      aria-label={`${r.ticker} position detail`}
                      onClick={() => setDetailKey(r.ticker + "|" + r.mic)}
                    >
                      <span className="sb-c sb-left">
                        <span className="sb-tk">
                          {r.ticker}
                          {r.status === "SUSPENDED" && (
                            <span className="sb-flag" role="img" aria-label="Suspended">
                              !
                            </span>
                          )}
                        </span>
                        <span className="sb-sub">
                          {hide ? "******" : r.crypto ? fmtNum(r.qty, 6) : qtyInUnit(r.qty, purchaseUnit)}
                        </span>
                      </span>
                      <span className="sb-c">
                        <span className="sb-main tnum">{hide ? "******" : fmtCompact(r.cost)}</span>
                        <span className="sb-sub tnum">{hide ? "******" : fmtPriceCompact(r.avg)}</span>
                      </span>
                      <span className="sb-c">
                        <span className="sb-main tnum">
                          {hide ? "******" : fmtCompact(r.value)}
                        </span>
                        <span className={"sb-sub tnum " + (r.priceBase === null ? "" : priceUp ? "pos" : "neg")}>
                          {hide ? "******" : fmtPriceCompact(r.priceBase)}
                        </span>
                      </span>
                      <span className="sb-c">
                        <span className={"sb-main tnum " + pnlCls(amt)}>
                          {hide ? "******" : r.value === null ? "—" : fmtSignedCompact(r.value - r.cost)}
                        </span>
                        <span className={"sb-sub tnum " + pnlCls(amt)}>
                          {p === null ? "—" : fmtPctSigned(p)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </section>
            </div>
          ),
        )}
      </div>

    </div>
  );
}


function LogoAvatar({
  ticker,
  mic,
  name,
  className,
}: {
  ticker: string;
  mic: string;
  name: string;
  className: string;
}) {
  const { data } = useJournal();
  const ref = data?.refTable.find((x) => x.mic === mic);
  const prefix = (ref?.prefix_tradingview || "").trim();
  const tickerU = ticker.toUpperCase();
  const symbol = prefix
    ? tickerU.startsWith(prefix.toUpperCase())
      ? tickerU
      : prefix + tickerU
    : null;
  const stateLogo = symbol ? data?.logos[symbol] : undefined;
  const lazyQuery = useQuery({
    queryKey: ["companyLogo", ticker, mic],
    queryFn: async () => await api.getCompanyLogo({ ticker, mic }),
    staleTime: Infinity,
    enabled: stateLogo === undefined,
  });
  const [failed, setFailed] = useState(false);
  const url = failed
    ? null
    : typeof stateLogo === "string"
      ? stateLogo
      : stateLogo === undefined && lazyQuery.data?.found
        ? (lazyQuery.data.url ?? null)
        : null;
  const initials = cleanName(name || ticker)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <div className={className + (url ? " has-logo" : "")} aria-hidden="true">
      {url ? (
        <img src={url} alt="" fetchPriority="high" onError={() => setFailed(true)} />
      ) : (
        initials || ticker.slice(0, 2)
      )}
    </div>
  );
}


function PositionDetail({
  row: r,
  onBack,
  goTx,
}: {
  row: SnapshotRow;
  onBack: () => void;
  goTx: (t: string) => void;
}) {
  const { snap, data, hide } = useJournal();
  const purchaseUnit = usePurchaseUnit();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const M = "******";

  if (!snap || !data) return null;

  const potential = r.value === null ? null : r.value - r.cost;
  const pct = potential !== null && r.cost > 0 ? (potential / r.cost) * 100 : null;
  const equity = snap.cash + snap.mv;
  const alloc = r.value !== null && equity > 0 ? (r.value / equity) * 100 : null;

  const statRows: { label: string; value: string; cls?: string }[] = [
    {
      label: r.crypto ? "Quantity" : `Quantity (${unitWord(purchaseUnit)})`,
      value: hide
        ? M
        : r.crypto
          ? fmtNum(r.qty, 6)
          : isLotUnit(purchaseUnit)
            ? fmtQtyInUnit(r.qty, purchaseUnit)
            : fmtShares(r.qty),
    },
    { label: "Avg Buy Price", value: hide ? M : fmtPrice2(r.avg) },
    { label: "Current Price", value: hide ? M : fmtPrice2(r.priceBase) },
    { label: "Invested", value: hide ? M : fmtNum(r.cost, 2) },
    { label: "Current Value", value: hide ? M : fmtNum(r.value, 2) },
    {
      label: "Gain/Loss",
      value: hide ? M : potential === null ? "—" : fmtSigned(potential),
      cls: pnlCls(potential) || undefined,
    },
    {
      label: "Return",
      value: pct === null ? "—" : fmtPctSigned(pct),
      cls: pnlCls(pct) || undefined,
    },
  ];

  return (
    <div className="pd">

      <div className="stack" style={{ paddingTop: 4 }}>
        <section className="card pd-id">
          <LogoAvatar ticker={r.ticker} mic={r.mic} name={r.name} className="pd-avatar" />
          <div className="pd-id-main">
            <div className="pd-id-line">
              <span className="pd-tk">{r.ticker}</span>
              {r.status && <span className="pd-tag pd-tag-status">{r.status}</span>}
            </div>
            <div className="pd-co">{cleanName(r.name) || r.mic}</div>
          </div>
          <button
            type="button"
            className="pd-gear"
            aria-label={`Position settings for ${r.ticker}`}
            onClick={() => setSettingsOpen(true)}
          >
            <IconSettings size={20} />
          </button>
        </section>

        <section className="card pd-stats" aria-label={`${r.ticker} position statistics`}>
          {statRows.map((s) => (
            <div key={s.label} className="pd-stat">
              <span className="pd-stat-k">{s.label}</span>
              <span className={"pd-stat-v tnum " + (s.cls || "")}>{s.value}</span>
            </div>
          ))}
        </section>

        <section className="card pd-alloc">
          <span className="pd-alloc-k">Portfolio Weight</span>
          <span className="pd-alloc-v">
            {alloc !== null && (
              <svg className="pd-donut" viewBox="0 0 36 36" width="22" height="22" aria-hidden="true">
                <circle className="pd-donut-bg" cx="18" cy="18" r="15.9155" pathLength={100} />
                <circle
                  className="pd-donut-fg"
                  cx="18"
                  cy="18"
                  r="15.9155"
                  pathLength={100}
                  strokeDasharray={`${Math.min(100, Math.max(0, alloc))} 100`}
                />
              </svg>
            )}
            <b className="tnum">{alloc === null ? "—" : `${formatValue(alloc)}%`}</b>
          </span>
        </section>

        <section className="card pd-hist" aria-label={`${r.ticker} transaction history`}>
          <div className="pd-hist-head">
            <h2>Transaction History</h2>
            <button type="button" className="pd-seeall" onClick={() => goTx(r.ticker)}>
              See All <IconChev size={15} />
            </button>
          </div>
        </section>

        <button type="button" className="pd-back-bottom" aria-label="Back to portfolio" onClick={onBack}>
          <span style={{ display: "inline-flex", transform: "rotate(180deg)" }} aria-hidden="true">
            <IconChev size={18} />
          </span>
          Back
        </button>

      </div>

      {settingsOpen && (
        <PositionSettingsModal row={r} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

function PositionSettingsModal({
  row: r,
  onClose,
}: {
  row: SnapshotRow;
  onClose: () => void;
}) {
  const { data } = useJournal();
  const { money0 } = useMoney();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [confirmDelist, setConfirmDelist] = useState(false);
  const [oldShares, setOldShares] = useState("1");
  const [newShares, setNewShares] = useState("");
  const [splitDate, setSplitDate] = useState(() => localDateKey());

  const delisted = r.status === "DELISTED";
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  const statusMutation = useMutation({
    mutationFn: async (status: "DELISTED" | null) => {
      if (!data) throw new Error("Journal not loaded.");
      return await api.setPositionStatus({
        expectedRevision: data.revision,
        ticker: r.ticker,
        mic: r.mic,
        status,
      });
    },
    onSuccess: (_res, status) => {
      setError("");
      setConfirmDelist(false);
      setDone(
        status === "DELISTED"
          ? `${r.ticker} marked as delisted — the full invested amount is booked as a realized loss.`
          : `${r.ticker} is no longer marked as delisted.`,
      );
    },
    onError: fail,
  });

  const splitMutation = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error("Journal not loaded.");
      return await api.splitTrade({
        expectedRevision: data.revision,
        ticker: r.ticker,
        mic: r.mic,
        oldShares: Number(oldShares),
        newShares: Number(newShares),
        splitDate,
      });
    },
    onSuccess: () => {
      setError("");
      setDone(
        `Split applied to ${r.ticker}. Quantity and average price were adjusted; the invested amount is unchanged.`,
      );
    },
    onError: fail,
  });

  const undoMutation = useMutation({
    mutationFn: async (splitId: string) => {
      if (!data) throw new Error("Journal not loaded.");
      return await api.undoSplit({ expectedRevision: data.revision, splitId });
    },
    onSuccess: () => {
      setError("");
      setDone(`The split on ${r.ticker} was undone and the original trade restored.`);
    },
    onError: fail,
  });

  const busy = statusMutation.isPending || splitMutation.isPending || undoMutation.isPending;

  const appliedSplit = data?.trades.find(
    (t) => t.ticker === r.ticker && t.mic === r.mic && t.isSplit && !t.consolidatedInto,
  );
  const splitTrades = data
    ? data.trades.filter(
        (t) =>
          t.ticker === r.ticker &&
          t.mic === r.mic &&
          (t.action === "BUY" || t.action === "SELL") &&
          !t.consolidatedInto,
      )
    : [];

  const oldN = Number(oldShares);
  const newN = Number(newShares);
  const ratioValid =
    Number.isInteger(oldN) && oldN > 0 && Number.isInteger(newN) && newN > 0 && oldN !== newN;


  const newQty = ratioValid
    ? splitTrades.reduce(
        (sum, t) =>
          sum +
          (t.action === "SELL" ? -1 : 1) * Math.floor(((t.qty ?? 0) * newN) / oldN + 1e-9),
        0,
      )
    : null;
  const newAvg = newQty !== null && newQty > 0 ? (r.avg * r.qty) / newQty : null;
  const direction = ratioValid ? (newN > oldN ? "Stock split" : "Reverse split") : null;

  const applySplit = () => {
    if (!ratioValid) {
      setError("Enter a valid ratio: whole numbers, and new shares must differ from old shares.");
      return;
    }
    if (newQty !== null && newQty < 1) {
      setError("The quantity after this reverse split would be 0. Choose a smaller ratio.");
      return;
    }
    setError("");
    splitMutation.mutate();
  };

  return (
    <Modal title="Position Settings" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Notice text={error} kind="error" />
        <Notice text={done} kind="ok" />

        <section aria-label={`${r.ticker} delisted setting`}>
          <div className="ps-row">
            <div className="ps-txt">
              <div className="ps-title">Delisted</div>
              <p className="ps-desc">
                When on, this holding is written off completely: its value drops to 0 and the full
                invested amount ({money0(r.cost)}) is booked as a realized loss — a 100% loss.
                Turning it off restores the original figures.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={delisted}
              aria-label={`Delisted for ${r.ticker}`}
              className={"ps-switch" + (delisted ? " on" : "")}
              disabled={busy}
              onClick={() => {
                setError("");
                if (delisted) statusMutation.mutate(null);
                else setConfirmDelist(true);
              }}
            >
              <span className="ps-knob" />
            </button>
          </div>
          {r.status === "SUSPENDED" && (
            <p className="ps-desc">
              This position is currently marked SUSPENDED. Turning Delisted on replaces that status.
            </p>
          )}
        </section>

        <section aria-label={`${r.ticker} stock split setting`} className="ps-sec">
          <div className="ps-title">Stock Split / Reverse Split</div>
          {appliedSplit && (
            <div className="ps-row" style={{ marginTop: 6 }}>
              <p className="ps-desc" style={{ flex: 1, minWidth: 0 }}>
                A split of {appliedSplit.splitRatio ?? "—"} was applied on{" "}
                {appliedSplit.splitDate ?? appliedSplit.date}.
              </p>
              <button
                type="button"
                className="ax-btn"
                disabled={busy}
                onClick={() => undoMutation.mutate(appliedSplit.id)}
              >
                Undo split
              </button>
            </div>
          )}
          <div className="flex flex-col gap-3" style={{ marginTop: 8 }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Old shares">
                <input
                  {...FIELDS.splitTrade.oldShares}
                  aria-label="Old shares"
                  className={inputCls}
                  style={inputStyle}
                  inputMode="numeric"
                  value={oldShares}
                  disabled={busy}
                  onChange={(e) => setOldShares(e.target.value)}
                />
              </Field>
              <Field label="New shares">
                <input
                  {...FIELDS.splitTrade.newShares}
                  aria-label="New shares"
                  className={inputCls}
                  style={inputStyle}
                  inputMode="numeric"
                  value={newShares}
                  disabled={busy}
                  onChange={(e) => setNewShares(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Split date">
              <input
                {...FIELDS.splitTrade.splitDate}
                type="date"
                aria-label="Split date"
                className={inputCls}
                style={inputStyle}
                value={splitDate}
                disabled={busy}
                onChange={(e) => setSplitDate(e.target.value)}
              />
            </Field>
            {direction && newQty !== null && newAvg !== null && (
              <p className="ps-desc">
                {direction} {oldN}:{newN} — quantity {fmtShares(r.qty)} → {fmtShares(newQty)}{" "}
                shares, avg price {fmtPrice2(r.avg)} → {fmtPrice2(newAvg)}. The invested amount
                stays the same.
              </p>
            )}
            <div className="ax-btns">
              <button
                type="button"
                className="ax-btn pri"
                disabled={busy || !ratioValid}
                onClick={applySplit}
              >
                Apply split
              </button>
            </div>
          </div>
        </section>
      </div>

      {confirmDelist && (
        <ConfirmDialog
          message={`Mark ${r.ticker} as delisted? The full invested amount (${money0(r.cost)}) will be booked as a realized loss — a 100% loss — and the position will be written off.`}
          confirmLabel="Mark delisted"
          onConfirm={() => statusMutation.mutate("DELISTED")}
          onCancel={() => setConfirmDelist(false)}
        />
      )}
    </Modal>
  );
}
