import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { api } from "./api";


export interface HeaderSettings {
  color: string | null;

  opacity: number;

  blur: number;
}

export const DEFAULT_HEADER_SETTINGS: HeaderSettings = {
  color: "#e9e9e9",
  opacity: 0,
  blur: 0,
};

export function useHeaderSettings(): HeaderSettings {
  const q = useQuery({
    queryKey: ["headerColors"],
    queryFn: async () => await api.getHeaderColors({}),
  });
  if (!q.data) return DEFAULT_HEADER_SETTINGS;
  const color = q.data.color ?? null;
  const storedOpacity =
    typeof q.data.opacity === "number" ? q.data.opacity : DEFAULT_HEADER_SETTINGS.opacity;
  return {
    color,


    opacity: storedOpacity,
    blur: typeof q.data.blur === "number" ? q.data.blur : DEFAULT_HEADER_SETTINGS.blur,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}


export function headerBarStyle(
  input: HeaderSettings | string | null,
): CSSProperties | undefined {
  const settings: HeaderSettings =
    typeof input === "string" || input === null
      ? { ...DEFAULT_HEADER_SETTINGS, color: input }
      : input;
  const { color, opacity, blur } = settings;
  const alpha = Math.min(1, Math.max(0, opacity / 100));
  const backdropFilter =
    blur > 0 ? `blur(${blur}px) saturate(180%)` : "none";
  if (color) {
    return {
      background: hexToRgba(color, alpha),
      backdropFilter,
      WebkitBackdropFilter: backdropFilter,
    } as CSSProperties;
  }


  const a1 = (0.82 * alpha).toFixed(3);
  const a2 = (0.6 * alpha).toFixed(3);
  return {
    background: `linear-gradient(160deg, rgba(11, 40, 50, ${a1}), rgba(18, 70, 84, ${a2}))`,
    backdropFilter,
    WebkitBackdropFilter: backdropFilter,
  } as CSSProperties;
}
