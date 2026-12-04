import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { api } from "./api";


export interface TableSettings {
  color: string | null;

  opacity: number;

  blur: number;
}

export const DEFAULT_TABLE_SETTINGS: TableSettings = {
  color: "#fffefe",
  opacity: 61,
  blur: 10,
};

export function useTableSettings(): TableSettings {
  const q = useQuery({
    queryKey: ["tableStyle"],
    queryFn: async () => await api.getTableStyle({}),
  });
  if (!q.data) return DEFAULT_TABLE_SETTINGS;
  const color = q.data.color ?? null;
  const storedOpacity =
    typeof q.data.opacity === "number" ? q.data.opacity : DEFAULT_TABLE_SETTINGS.opacity;
  return {
    color,


    opacity: storedOpacity,
    blur: typeof q.data.blur === "number" ? q.data.blur : DEFAULT_TABLE_SETTINGS.blur,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}


export function tableVars(settings: TableSettings): CSSProperties {
  const { color, opacity, blur } = settings;
  const alpha = Math.min(1, Math.max(0, opacity / 100));
  const vars: Record<string, string> = {
    "--table-blur": `${blur}px`,
  };
  if (color) {


    vars["--table-bg"] =
      `linear-gradient(180deg, rgba(255, 255, 255, ${(0.35 * alpha).toFixed(3)}), rgba(255, 255, 255, 0) 50%), ` +
      hexToRgba(color, alpha);
  } else if (alpha < 1) {
    vars["--table-bg"] = `rgba(var(--table-rgb), ${alpha})`;
  }
  return vars as CSSProperties;
}
