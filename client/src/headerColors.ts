import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { api } from "./api";


export interface HeaderSettings {
  color: string | null;

  opacity: number;

  blur: number;
}

export const DEFAULT_HEADER_SETTINGS: HeaderSettings = {
  color: "#783030",
  opacity: 34,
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

function mixWithWhite(hex: string, amount: number, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgba(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)}, ${alpha})`;
}

function labelVars(hex: string, alpha: number): Record<string, string> {
  // The title is content, not band tint: at 0% opacity the band matches
  // the background, but the title must not disappear with it, so its
  // glass fill keeps a readable floor. Above the floor it follows the
  // Header opacity exactly as before.
  const labelAlpha = Math.max(alpha, 0.4);
  return {
    "--header-label-color": hexToRgba(hex, labelAlpha),
    "--header-label-hi": mixWithWhite(hex, 0.55, labelAlpha),
    "--header-label-lo": hexToRgba(hex, Math.min(1, labelAlpha * 0.85)),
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
  // Saturation follows the Header setting: at 0% opacity / 0px blur it
  // is 100%, so the transparent band takes the color of the background
  // behind it with no foreign tint, returning to 180% by 25% opacity
  // or 2px blur. The glass shape itself (displacement, border, shadow,
  // sheen) stays constant like the navbar's, even at 0/0; --header-fx
  // only fades the decorative green glow (.hero::after).
  const fx = Math.min(1, Math.max(alpha * 4, Math.max(0, blur) / 2));
  const sat = 100 + 80 * fx;
  const backdropFilter =
    blur > 0 ? `blur(${blur}px) saturate(${sat.toFixed(1)}%)` : "none";
  const fxVars = {
    "--header-fx": fx.toFixed(3),
    "--header-sat": `${sat.toFixed(1)}%`,
    "--header-blur": `${Math.max(0, blur)}px`,
  };
  if (color) {
    return {
      background: hexToRgba(color, alpha),
      backdropFilter,
      WebkitBackdropFilter: backdropFilter,
      "--header-setting-color": color,
      ...fxVars,
      ...labelVars(color, alpha),
    } as CSSProperties;
  }


  const a1 = (0.82 * alpha).toFixed(3);
  const a2 = (0.6 * alpha).toFixed(3);
  return {
    background: `linear-gradient(160deg, rgba(11, 40, 50, ${a1}), rgba(18, 70, 84, ${a2}))`,
    backdropFilter,
    WebkitBackdropFilter: backdropFilter,
    "--header-setting-color": "#124654",
    ...fxVars,
    ...labelVars("#124654", alpha),
  } as CSSProperties;
}
