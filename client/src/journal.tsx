import { useQuery } from "@tanstack/react-query";
import {
createContext,
useCallback,
useContext,
useEffect,
useMemo,
useRef,
useState,
type ReactNode,
} from "react";
import { api, type ApiResponse } from "./api";
import { createEngine, formatValue, type Engine, type Snapshot } from "../../server/src/engine";
import { useBenchmarkId, type BenchmarkId } from "./benchmark";

export type StateData = ApiResponse<typeof api, "getState">;

export type SeriesPt = { d: string; v: number; val: number };
export type BenchPt = { d: string; c: number };

interface Journal {
  data: StateData | undefined;
  isLoading: boolean;
  isError: boolean;
  engine: Engine | null;
  snap: Snapshot | null;
  hide: boolean;
  setHide: (v: boolean) => void;
  refetch: () => void;

  realizedSeries: SeriesPt[] | null;

  refreshRealized: () => void;
  benchmarkId: BenchmarkId;
  benchmarkPoints: BenchPt[] | null;
}

const JournalCtx = createContext<Journal | null>(null);

export function JournalProvider({ children }: { children: ReactNode }) {
  const query = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [hide, setHideState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("home.hide") === "1";
    } catch {
      return false;
    }
  });
  const setHide = (v: boolean) => {
    setHideState(v);
    try {
      window.localStorage.setItem("home.hide", v ? "1" : "0");
    } catch {

    }
  };

  const { engine, snap } = useMemo(() => {
    const data = query.data;
    if (!data || !data.seeded) return { engine: null, snap: null };
    const eng = createEngine({
      trades: data.trades,
      prices: data.prices,
      fxToIDR: data.fxToIDR,
      baseCurrency: data.baseCurrency,
      buyFeePct: data.buyFeePct,
      sellFeePct: data.sellFeePct,
      positionStatus: data.positionStatus,
      refTable: data.refTable,
    });
    return { engine: eng, snap: eng.snapshot() };
  }, [query.data]);


  const data = query.data;
  const tradesKey = useMemo(() => {
    if (!data || !data.seeded) return "";


    let h = 2166136261;
    const mix = (s: string) => {
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
    };
    for (const t of data.trades) mix(JSON.stringify(t));
    mix(`${data.baseCurrency}|${data.buyFeePct}|${data.sellFeePct}|${JSON.stringify(data.positionStatus)}`);
    const now = new Date();
    const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    return `${data.profile}:${(h >>> 0).toString(36)}:${data.trades.length}:${dayKey}`;
  }, [data]);
  const [chartNonce, setChartNonce] = useState(0);
  const refreshRealized = useCallback(() => setChartNonce((n) => n + 1), []);
  const seriesKey = tradesKey ? `${tradesKey}:${chartNonce}` : "";
  const [seriesCache, setSeriesCache] = useState<{ key: string; pts: SeriesPt[] } | null>(null);
  const seriesCacheRef = useRef<{ key: string; pts: SeriesPt[] } | null>(null);
  const seriesFetchRef = useRef("");
  const [seriesRetry, setSeriesRetry] = useState(0);

  useEffect(() => {
    if (!seriesKey) return;
    if (seriesCacheRef.current?.key === seriesKey) return;
    const fetchKey = `${seriesKey}:${seriesRetry}`;
    if (seriesFetchRef.current === fetchKey) return;
    seriesFetchRef.current = fetchKey;
    let cancelled = false;
    let retryTimer = 0;
    void (async () => {
      try {
        const res = await api.getPortfolioSeries({});
        if (cancelled) return;
        const pts: SeriesPt[] = res.points.map((p) => {
          const v = p.realized + p.unrealized;
          return { d: p.d, v, val: p.value };
        });
        const done = { key: seriesKey, pts };
        seriesCacheRef.current = done;
        setSeriesCache(done);
      } catch {
        if (!cancelled && seriesRetry < 40) {
          retryTimer = window.setTimeout(() => {
            seriesFetchRef.current = "";
            setSeriesRetry((n) => n + 1);
          }, 15000);
        }
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
    };
  }, [seriesKey, seriesRetry]);

  const benchmarkId = useBenchmarkId();
  const [benchmarkCache, setBenchmarkCache] = useState<{ key: string; pts: BenchPt[] } | null>(null);
  const benchmarkFetchRef = useRef("");
  useEffect(() => {
    if (!seriesKey || benchmarkId === "none") return;
    const fetchKey = `${seriesKey}:${benchmarkId}`;
    if (benchmarkFetchRef.current === fetchKey) return;
    benchmarkFetchRef.current = fetchKey;
    let cancelled = false;
    void (async () => {
      try {
        const res = await api.getBenchmarkHistory({ id: benchmarkId });
        if (!cancelled) setBenchmarkCache({ key: fetchKey, pts: res.points });
      } catch {
        if (!cancelled) setBenchmarkCache({ key: fetchKey, pts: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [seriesKey, benchmarkId]);
  const benchmarkPoints: BenchPt[] | null =
    benchmarkId === "none"
      ? null
      : benchmarkCache && benchmarkCache.key === `${seriesKey}:${benchmarkId}`
        ? benchmarkCache.pts
        : null;

  const value: Journal = {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    engine,
    snap,
    hide,
    setHide,
    refetch: () => {
      void query.refetch();
    },
    realizedSeries: seriesCache && seriesCache.key === seriesKey ? seriesCache.pts : null,
    refreshRealized,
    benchmarkId,
    benchmarkPoints,
  };
  return <JournalCtx.Provider value={value}>{children}</JournalCtx.Provider>;
}

export function useJournal(): Journal {
  const ctx = useContext(JournalCtx);
  if (!ctx) throw new Error("useJournal outside JournalProvider");
  return ctx;
}


export function useMoney() {
  const { snap, hide } = useJournal();
  const sym = snap ? (snap.sym.endsWith(" ") ? snap.sym : snap.sym + " ") : "Rp ";
  return {
    sym,
    money: (n: number | null | undefined): string => {
      if (hide) return "******";
      if (n === null || n === undefined || Number.isNaN(n)) return "—";
      const sign = n < 0 ? "-" : "";
      return sign + sym + formatValue(Math.abs(n));
    },

    money0: (n: number | null | undefined): string => {
      if (hide) return sym.trim() + " ******";
      if (n === null || n === undefined || Number.isNaN(n)) return "—";
      return (n < 0 ? "-" : "") + sym + formatValue(Math.abs(n));
    },

    moneyCompact: (n: number | null | undefined): string => {
      if (hide) return sym.trim() + " ******";
      if (n === null || n === undefined || Number.isNaN(n)) return "—";
      const a = Math.abs(n);
      const scaled = (v: number, suffix: string): string =>
        v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + suffix;
      let body: string;
      if (a >= 1e12) body = scaled(a / 1e12, "T");
      else if (a >= 1e9) body = scaled(a / 1e9, "B");
      else if (a >= 1e6) body = scaled(a / 1e6, "M");
      else body = formatValue(a);
      return (n < 0 ? "-" : "") + sym + body;
    },
    qty: (n: number | null | undefined): string => {
      if (hide) return "******";
      if (n === null || n === undefined || Number.isNaN(n)) return "—";
      return formatValue(n);
    },
  };
}
