import type { SeriesPt } from "./journal";


export type Resolution = "daily" | "weekly" | "monthly" | "quarterly";

export function resolutionForSpan(spanDays: number): Resolution {
  if (spanDays <= 366) return "daily";
  if (spanDays <= 5 * 366) return "weekly";
  if (spanDays <= 10 * 366) return "monthly";
  return "quarterly";
}

export function periodKey(res: Resolution, d: string): string {
  if (res === "monthly") return d.slice(0, 7);
  if (res === "quarterly") {
    const month = Number(d.slice(5, 7));
    return `${d.slice(0, 4)}-Q${Math.floor((month - 1) / 3) + 1}`;
  }
  const dt = new Date(`${d}T00:00:00Z`);
  const dow = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt.toISOString().slice(0, 10);
}

export class PeriodBucketer {
  fed = 0;
  private done: SeriesPt[] = [];
  private curKey: string | null = null;
  private cur: SeriesPt | null = null;
  private first: SeriesPt | null = null;

  constructor(
    private res: Resolution,
    private anchorFirst = false,
  ) {}

  push(pt: SeriesPt): void {
    if (this.first === null) this.first = pt;
    const key = periodKey(this.res, pt.d);
    if (this.curKey !== null && key !== this.curKey && this.cur) {
      this.done.push(this.cur);
    }
    this.curKey = key;
    this.cur = pt;
    this.fed += 1;
  }

  points(): SeriesPt[] {
    const buckets = this.cur ? [...this.done, this.cur] : [...this.done];
    if (this.anchorFirst && this.first && buckets[0] && buckets[0].d !== this.first.d) {
      return [this.first, ...buckets];
    }
    return buckets;
  }
}

export function lttbIndices(ys: number[], threshold: number): number[] {
  const n = ys.length;
  if (threshold >= n) return ys.map((_, i) => i);
  if (threshold < 3) return [0, n - 1];
  const sampled: number[] = [0];
  const every = (n - 2) / (threshold - 2);
  let a = 0;
  for (let i = 0; i < threshold - 2; i++) {
    const avgStart = Math.floor((i + 1) * every) + 1;
    const avgEnd = Math.min(Math.floor((i + 2) * every) + 1, n);
    let avgX = 0;
    let avgY = 0;
    let cnt = 0;
    for (let j = avgStart; j < avgEnd; j++) {
      const y = ys[j];
      if (y === undefined) continue;
      avgX += j;
      avgY += y;
      cnt += 1;
    }
    if (cnt > 0) {
      avgX /= cnt;
      avgY /= cnt;
    }
    const rangeStart = Math.floor(i * every) + 1;
    const rangeEnd = Math.min(Math.floor((i + 1) * every) + 1, n);
    const ax = a;
    const ay = ys[a] ?? 0;
    let maxArea = -1;
    let nextA = rangeStart;
    for (let j = rangeStart; j < rangeEnd; j++) {
      const y = ys[j];
      if (y === undefined) continue;
      const area = Math.abs((ax - avgX) * (y - ay) - (ax - j) * (avgY - ay)) * 0.5;
      if (area > maxArea) {
        maxArea = area;
        nextA = j;
      }
    }
    sampled.push(nextA);
    a = nextA;
  }
  sampled.push(n - 1);
  return sampled;
}
