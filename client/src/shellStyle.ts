import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { api } from "./api";


export interface ShellSettings {
  color: string | null;

  opacity: number;

  blur: number;
}

export const DEFAULT_SHELL_SETTINGS: ShellSettings = {
  color: "#f3f1f1",
  opacity: 0,
  blur: 0,
};

export function useShellSettings(): ShellSettings {
  const q = useQuery({
    queryKey: ["shellStyle"],
    queryFn: async () => await api.getShellStyle({}),
  });
  if (!q.data) return DEFAULT_SHELL_SETTINGS;
  const color = q.data.color ?? null;
  const storedOpacity =
    typeof q.data.opacity === "number" ? q.data.opacity : DEFAULT_SHELL_SETTINGS.opacity;
  return {
    color,


    opacity: storedOpacity,
    blur: typeof q.data.blur === "number" ? q.data.blur : DEFAULT_SHELL_SETTINGS.blur,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}


export function shellVars(settings: ShellSettings): CSSProperties {
  const { color, opacity, blur } = settings;
  const alpha = Math.min(1, Math.max(0, opacity / 100));
  const vars: Record<string, string> = {
    "--shell-blur": `${blur}px`,
  };
  if (color) {


    vars["--shell-bg"] =
      `linear-gradient(180deg, rgba(255, 255, 255, ${(0.35 * alpha).toFixed(3)}), rgba(255, 255, 255, 0) 50%), ` +
      hexToRgba(color, alpha);
  } else if (alpha < 1) {
    vars["--shell-bg"] = `rgba(var(--shell-rgb), ${alpha})`;
  }
  return vars as CSSProperties;
}
