import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";

export type BenchmarkId = ApiResponse<typeof api, "getBenchmark">["id"];

export interface BenchmarkDef {
  id: Exclude<BenchmarkId, "none">;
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

export const DEFAULT_BENCHMARK_ID: BenchmarkId = "ihsg";

export function benchmarkDef(id: BenchmarkId): BenchmarkDef | null {
  return BENCHMARKS.find((b) => b.id === id) ?? null;
}

export function useBenchmarkId(): BenchmarkId {
  const q = useQuery({
    queryKey: ["benchmark"],
    queryFn: async () => await api.getBenchmark({}),
  });
  return q.data?.id ?? DEFAULT_BENCHMARK_ID;
}
