import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, type ReactNode } from "react";
import { formatValue } from "../../server/src/engine";
import { api } from "./api";
import { widgetSize, type WidgetSize } from "./spaceTarget";


const HERO_CACHE_KEY = "widget.summary.v2";

const pct1 = (n: number) => `${n >= 0 ? "+" : "-"}${formatValue(Math.abs(n))}%`;
const pct2 = (n: number) =>
  `${n >= 0 ? "+" : "-"}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const pnlCls = (n: number | null | undefined): string =>
  n === null || n === undefined || n === 0 ? "" : n > 0 ? "pos" : "neg";
const cleanName = (n: string) => n.replace(/^PT\s+/i, "").replace(/\s+Tbk\.?$/i, "");

type PanelData = Awaited<ReturnType<typeof api.getWidgetTopPanel>>;

function ChartPanel({ data, compact }: { data: PanelData; compact: boolean }) {
  const benchOn = data.benchName !== null;
  const geom = useMemo(() => {
    const port = data.port;
    const bench = data.bench;
    if (port.length < 2) return null;
    const W = 360;
    const H = 130;
    const GUTTER = 30;
    const plotW = benchOn ? W - GUTTER : W;
    const vs = [...port];
    for (const b of bench) if (b !== null) vs.push(b);
    let min = Math.min(...vs);
    let max = Math.max(...vs);
    if (max === min) {
      max += 1;
      min -= 1;
    }
    const pad = (max - min) * 0.12;
    min -= pad;
    max += pad;
    const x = (i: number) => (i / (port.length - 1)) * plotW;
    const y = (v: number) => H - ((v - min) / (max - min)) * H;
    const line = port
      .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(" ");
    const area = `${line} L${plotW},${H} L0,${H} Z`;
    let benchLine: string | null = null;
    if (benchOn) {
      const segs: string[] = [];
      let pen = false;
      bench.forEach((b, i) => {
        if (b === null) {
          pen = false;
          return;
        }
        segs.push(`${pen ? "L" : "M"}${x(i).toFixed(1)},${y(b).toFixed(1)}`);
        pen = true;
      });
      benchLine = segs.length ? segs.join(" ") : null;
    }
    const up = (port[port.length - 1] ?? 0) >= (port[0] ?? 0);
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
    return { line, area, benchLine, y, up, min, max, ticks, tickDec, plotW, W, H };
  }, [data.port, data.bench, benchOn]);

  const portColor = benchOn ? "#0d8a6d" : geom?.up ? "#0d8a6d" : "#be123c";

  return (
    <section className="card widget-panel" aria-label="Portfolio performance">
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
              <span className={"bench-val " + pnlCls(data.portPct)}>
                {data.portPct === null ? "—" : pct2(data.portPct)}
              </span>
            </div>
            <div className="bench-item">
              <span className="bench-swatch" style={{ background: "#7c3aed" }} />
              <span className="bench-name">{data.benchName}</span>
              <span className={"bench-val " + pnlCls(data.benchPct)}>
                {data.benchPct === null ? "—" : pct2(data.benchPct)}
              </span>
            </div>
          </div>
        ) : (
          <span className="bench-off-label">Benchmark off</span>
        )}
      </div>
      <div className="chart-wrap">
        {geom ? (
          <svg
            viewBox={`0 0 ${geom.W} ${geom.H}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={benchOn ? "Cumulative return versus benchmark chart" : "Total return chart"}
          >
            <defs>
              <linearGradient id="wpfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={portColor} stopOpacity=".35" />
                <stop offset="1" stopColor={portColor} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={geom.area} fill="url(#wpfill)" />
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
          </svg>
        ) : (
          <div className="bench-note">No history yet</div>
        )}
        {benchOn && geom && !compact && (
          <>
            {geom.ticks.map((t) => (
              <span
                key={t}
                className="chart-tick"
                style={{ top: `${(geom.y(t) / geom.H) * 100}%` }}
              >
                {`${t.toFixed(geom.tickDec)}%`}
              </span>
            ))}
          </>
        )}
      </div>
      {data.start && (
        <div className="chart-readout">
          <span>{data.start}</span>
          <span>{data.end}</span>
        </div>
      )}
    </section>
  );
}

const moneyCompact = (sym: string, n: number | null | undefined): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const s = sym.endsWith(" ") ? sym : sym + " ";
  const a = Math.abs(n);
  const scaled = (v: number, suffix: string): string =>
    v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + suffix;
  let body: string;
  if (a >= 1e12) body = scaled(a / 1e12, "T");
  else if (a >= 1e9) body = scaled(a / 1e9, "B");
  else if (a >= 1e6) body = scaled(a / 1e6, "M");
  else body = formatValue(a);
  return (n < 0 ? "-" : "") + s + body;
};

const moneyShort = (sym: string, n: number | null | undefined): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const s = sym.endsWith(" ") ? sym : sym + " ";
  const a = Math.abs(n);
  const scaled = (v: number, dec: number, suffix: string): string =>
    v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suffix;
  let body: string;
  if (a >= 1e12) body = scaled(a / 1e12, 2, "T");
  else if (a >= 1e9) body = scaled(a / 1e9, 2, "B");
  else if (a >= 1e6) body = scaled(a / 1e6, 2, "M");
  else if (a >= 1e3) body = scaled(a / 1e3, 1, "K");
  else body = formatValue(a);
  return (n < 0 ? "-" : "") + s + body;
};

function HeroPanel({ data, compact }: { data: PanelData; compact: boolean }) {
  const money = compact ? moneyShort : moneyCompact;
  return (
    <section className="card widget-panel widget-hero" aria-label="Account summary">
      <div className="wh-glass">
        <div className="wh-top">
          <span className="wh-label">Market Value</span>
          {data.xirr !== null && (
            <span className="wh-xirr">
              XIRR{" "}
              <b className={pnlCls(data.xirr)}>
                {data.xirr > 0 ? "↗" : data.xirr < 0 ? "↘" : "→"}{" "}
                {compact ? `${data.xirr.toFixed(1)}%` : pct2(data.xirr)}
              </b>
            </span>
          )}
        </div>
        <div className="wh-value tnum">{money(data.sym, data.marketValue)}</div>
      </div>
      {compact ? (
        <div className="wh-grid">
          <div>
            <div className="k">Total Equity</div>
            <div className="v tnum">{money(data.sym, data.totalEquity)}</div>
          </div>
          <div>
            <div className="k">Unrealized P&amp;L</div>
            <div className={"v tnum " + pnlCls(data.unrealizedPnl)}>
              {money(data.sym, data.unrealizedPnl)}
            </div>
          </div>
        </div>
      ) : (
        <div className="wh-grid">
          <div>
            <div className="k">Total Investment</div>
            <div className="v tnum">{moneyCompact(data.sym, data.totalInvestment)}</div>
          </div>
          <div>
            <div className="k">Unrealized P&amp;L</div>
            <div className={"v tnum " + pnlCls(data.unrealizedPnl)}>
              {moneyCompact(data.sym, data.unrealizedPnl)}
            </div>
          </div>
          <div>
            <div className="k">Realized P&amp;L</div>
            <div className={"v tnum " + pnlCls(data.realizedPnl)}>
              {moneyCompact(data.sym, data.realizedPnl)}
            </div>
          </div>
          <div>
            <div className="k">Balance</div>
            <div className="v tnum">{moneyCompact(data.sym, data.balance)}</div>
          </div>
          <div className="wh-total">
            <div className="k">Total Equity</div>
            <div className="v tnum">{moneyCompact(data.sym, data.totalEquity)}</div>
          </div>
        </div>
      )}
    </section>
  );
}

function OverviewPanel({ data }: { data: PanelData }) {
  return (
    <section className="card widget-panel" aria-label="Portfolio overview">
      <h2>Portfolio Overview</h2>
      <div className="ov">
        <div>
          <div className="k">Total Positions</div>
          <div className="n">{data.positions}</div>
        </div>
        <div>
          <div className="k">In Profit</div>
          <div className="n pos">{data.inProfit}</div>
        </div>
        <div>
          <div className="k">In Loss</div>
          <div className="n neg">{data.inLoss}</div>
        </div>
      </div>
    </section>
  );
}

function PerformersPanel({ data, compact }: { data: PanelData; compact: boolean }) {
  const row = (e: PanelData["best"][number]) => (
    <div key={e.ticker} className="perf-item">
      <div className="perf-row">
        <span className="perf-avatar" aria-hidden="true">
          {e.ticker.slice(0, 2)}
        </span>
        <span className="nm">
          <div className="tk">{e.ticker}</div>
          <div className="co">{cleanName(e.name)}</div>
        </span>
        <span className={"chip-delta " + pnlCls(e.pct)}>{pct1(e.pct)}</span>
      </div>
    </div>
  );
  const best = compact ? data.best.slice(0, 3) : data.best;
  const worst = compact ? data.worst.slice(0, 3) : data.worst;
  return (
    <section className="card widget-panel" aria-label="Best and worst performers">
      <h2>Best Performers</h2>
      <div className="perf-list">
        {best.length === 0 && <div className="empty">No open positions to rank.</div>}
        {best.map(row)}
      </div>
      {worst.length > 0 && (
        <>
          <h2 style={{ marginTop: 12 }}>Underperformers</h2>
          <div className="perf-list">{worst.map(row)}</div>
        </>
      )}
    </section>
  );
}

const ALLOC_CLS: Record<string, string> = {
  Stocks: "c-stock",
  Crypto: "c-crypto",
  Cash: "c-cash",
  Other: "c-other",
};

function AllocationPanel({ data }: { data: PanelData }) {
  return (
    <section className="card widget-panel" aria-label="Asset allocation">
      <div className="alloc-head">
        <h2>Asset Allocation</h2>
      </div>
      <div className="bar" role="img" aria-label="Allocation bar">
        {data.alloc
          .filter((p) => p.pct > 0)
          .map((p) => (
            <span key={p.name} className={ALLOC_CLS[p.name] ?? "c-other"} style={{ flexGrow: p.pct }} />
          ))}
      </div>
      <div className="legend">
        {data.alloc.map((p) => (
          <span key={p.name}>
            <i className={"dot " + (ALLOC_CLS[p.name] ?? "c-other")} />
            {p.name} <b>{`${p.pct.toFixed(1)}%`}</b>
          </span>
        ))}
      </div>
    </section>
  );
}


const PANEL_CACHE_KEY = "widget.toppanel.v2";
const PANEL_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function isPanelData(x: unknown): x is PanelData {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o["seeded"] === "boolean" &&
    typeof o["panel"] === "string" &&
    Array.isArray(o["port"]) &&
    Array.isArray(o["bench"]) &&
    Array.isArray(o["best"]) &&
    Array.isArray(o["worst"]) &&
    Array.isArray(o["alloc"])
  );
}

function readPanelCache(): { data: PanelData; savedAt: number } | null {
  try {
    const raw = window.localStorage.getItem(PANEL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; data?: unknown };
    if (typeof parsed.savedAt !== "number" || !isPanelData(parsed.data)) return null;
    if (Date.now() - parsed.savedAt > PANEL_CACHE_MAX_AGE_MS) return null;
    return { data: parsed.data, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

function writePanelCache(data: PanelData): void {
  try {
    window.localStorage.setItem(PANEL_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {

  }
}

export function Widget({ snapshotSize }: { snapshotSize?: WidgetSize }) {
  useEffect(() => {
    try {
      window.localStorage.removeItem(HERO_CACHE_KEY);
    } catch {

    }
  }, []);
  const cached = useMemo(readPanelCache, []);
  const panel = useQuery({
    queryKey: ["widgetTopPanel"],
    queryFn: () => api.getWidgetTopPanel({}),
    retry: 2,
    retryDelay: (attempt) => Math.min(800 * 2 ** attempt, 4000),
    staleTime: 30_000,
    ...(cached ? { initialData: cached.data, initialDataUpdatedAt: cached.savedAt } : {}),
  });
  const fresh = panel.data;
  useEffect(() => {
    if (fresh && fresh.seeded && !panel.isPlaceholderData) writePanelCache(fresh);
  }, [fresh, panel.isPlaceholderData]);

  const size = snapshotSize ?? widgetSize ?? "small";
  const small = size === "small" || size === "watch" || size === "watch_round";
  const round = size === "watch_round";
  const rootCls =
    "widget-root" +
    (small ? " is-small" : size === "medium" ? " is-medium" : " is-large") +
    (round ? " is-round" : "");
  const data = panel.data;

  let body: ReactNode;
  if (!data && panel.isError) {
    body = (
      <section className="card widget-panel widget-center" role="alert" aria-label="Unavailable">
        Couldn’t load your portfolio. Tap to open Asset Manager.
      </section>
    );
  } else if (!data) {
    body = (
      <section className="card widget-panel widget-center" aria-label="Loading">
        Loading…
      </section>
    );
  } else if (!data.seeded) {
    body = (
      <section className="card widget-panel widget-center" aria-label="Asset Manager">
        Asset Manager. Open the app to create or import a profile.
      </section>
    );
  } else if (data.panel === "hero") {
    body = <HeroPanel data={data} compact={small} />;
  } else if (data.panel === "overview") {
    body = <OverviewPanel data={data} />;
  } else if (data.panel === "performers") {
    body = <PerformersPanel data={data} compact={small} />;
  } else if (data.panel === "allocation") {
    body = <AllocationPanel data={data} />;
  } else {
    body = <ChartPanel data={data} compact={small} />;
  }

  return <div className={rootCls}>{body}</div>;
}
