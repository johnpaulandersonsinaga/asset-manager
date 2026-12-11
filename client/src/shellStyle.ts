import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { api } from "./api";


export interface ShellSettings {
  color: string | null;

  opacity: number;

  blur: number;
}

export const DEFAULT_SHELL_SETTINGS: ShellSettings = {
  color: "#ffffff",
  opacity: 77,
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
  // Glass saturation follows the Navbar setting, same principle as the
  // header: at 0% opacity / 0px blur the navbar is fully transparent, so
  // it must show what is directly beneath it (e.g. a white panel) with
  // no saturation tint pulled from the dynamic background. Saturation
  // returns to the full 180% by 25% opacity or 2px blur. The liquid
  // displacement itself is untouched, so panel text still distorts.
  const fx = Math.min(1, Math.max(alpha * 4, Math.max(0, blur) / 2));
  const vars: Record<string, string> = {
    "--shell-blur": `${Math.max(0, blur)}px`,
    "--shell-fx": fx.toFixed(3),
    "--shell-sat": `${(100 + 80 * fx).toFixed(1)}%`,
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
