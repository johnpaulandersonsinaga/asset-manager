import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "./api";
import financeDoodleUrl from "./assets/finance-doodle.jpg";


export type BackgroundChoice =
  | "doodle"
  | "ashfall"
  | "snowfall"
  | "custom";

export interface BackgroundOption {
  id: BackgroundChoice;
  name: string;
  note: string;
}

export const BACKGROUND_OPTIONS: BackgroundOption[] = [
  { id: "doodle", name: "Finance Doodle", note: "Bundled pattern" },
  { id: "ashfall", name: "Ashfall", note: "Falling ash · WebGL shader" },
  { id: "snowfall", name: "Snowfall", note: "Falling snow · WebGL shader" },
  { id: "custom", name: "Custom image", note: "Your own image" },
];

export type BackgroundSize =
  | "auto"
  | "cover"
  | "contain"
  | "stretch"
  | "tile"
  | "center"
  | "fit";

export interface BackgroundSizeOption {
  id: BackgroundSize;
  name: string;
  note: string;
}

export const BACKGROUND_SIZE_OPTIONS: BackgroundSizeOption[] = [
  { id: "auto", name: "Auto", note: "Uses the image's original size" },
  {
    id: "cover",
    name: "Cover",
    note: "Fills the whole area without changing proportions; part of the image may be cropped",
  },
  {
    id: "contain",
    name: "Contain",
    note: "Shows the whole image without cropping; there may be empty space",
  },
  { id: "stretch", name: "Stretch / Fill", note: "Stretches the image to fill the area" },
  { id: "tile", name: "Tile / Repeat", note: "Repeats the image like a tile pattern" },
  { id: "center", name: "Center", note: "Places the image in the center" },
  { id: "fit", name: "Fit", note: "Fits the image width to the area" },
];

export const DEFAULT_BACKGROUND_SIZE: BackgroundSize = "tile";
export const DEFAULT_BACKGROUND_CHOICE: BackgroundChoice = "ashfall";

const ALL_SIZES: readonly string[] = [
  "auto",
  "cover",
  "contain",
  "stretch",
  "tile",
  "center",
  "fit",
];

interface BackgroundSizeVars {
  size: string;
  repeat: string;
  position: string;
}

export function backgroundSizeVars(size: BackgroundSize): BackgroundSizeVars {
  switch (size) {
    case "auto":
      return { size: "auto", repeat: "no-repeat", position: "0 0" };
    case "contain":
      return { size: "contain", repeat: "no-repeat", position: "center" };
    case "stretch":
      return { size: "100% 100%", repeat: "no-repeat", position: "center" };
    case "tile":
      return { size: "520px auto", repeat: "repeat", position: "0 0" };
    case "center":
      return { size: "auto", repeat: "no-repeat", position: "center" };
    case "fit":
      return { size: "100% auto", repeat: "no-repeat", position: "center" };
    case "cover":
    default:
      return { size: "cover", repeat: "no-repeat", position: "center" };
  }
}

const LS_KEY = "tj_background_v1";

interface StoredBackground {
  choice: BackgroundChoice;
  size: BackgroundSize;
  customUrl?: string | null;
}

const ALL_CHOICES: readonly string[] = [
  "doodle",
  "ashfall",
  "snowfall",
  "custom",
];


export function builtinBackgroundUrl(choice: BackgroundChoice): string | null {
  if (choice === "doodle") return financeDoodleUrl;
  return null;
}

function resolvedUrl(choice: BackgroundChoice): string {
  return builtinBackgroundUrl(choice) ?? financeDoodleUrl;
}


export function applyBackground(
  choice: BackgroundChoice,
  size: BackgroundSize = DEFAULT_BACKGROUND_SIZE,
  customUrl: string | null = null,
) {
  const root = document.documentElement;
  const style = root.style;
  root.classList.remove("bg-ashfall");
  root.classList.remove("bg-snowfall");
  const vars = backgroundSizeVars(size);
  style.setProperty("--page-pattern-size", vars.size);
  style.setProperty("--page-pattern-repeat", vars.repeat);
  style.setProperty("--page-pattern-position", vars.position);

  if (choice === "ashfall") {
    style.setProperty("--page-pattern", "none");
    root.classList.add("bg-ashfall");
  } else if (choice === "snowfall") {
    style.setProperty("--page-pattern", "none");
    root.classList.add("bg-snowfall");
  } else if (choice === "custom" && customUrl) {
    paintPatternUrl(style, customUrl);
  } else if (choice === "custom") {


    style.setProperty("--page-pattern", "none");
    root.classList.add("bg-ashfall");
  } else {
    paintPattern(style, choice);
  }

  try {
    const stored: StoredBackground = { choice, size, customUrl };
    window.localStorage.setItem(LS_KEY, JSON.stringify(stored));
  } catch {

  }
}

function paintPatternUrl(style: CSSStyleDeclaration, url: string) {
  style.setProperty(
    "--page-pattern",
    `url("${new URL(url, window.location.href).href}")`,
  );
}

function paintPattern(
  style: CSSStyleDeclaration,
  choice: BackgroundChoice,
) {
  paintPatternUrl(style, resolvedUrl(choice));
}


export function applyStoredBackground() {
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredBackground>;
      if (parsed.choice && ALL_CHOICES.includes(parsed.choice)) {
        const size =
          parsed.size && ALL_SIZES.includes(parsed.size)
            ? parsed.size
            : DEFAULT_BACKGROUND_SIZE;
        applyBackground(
          parsed.choice,
          size,
          typeof parsed.customUrl === "string" ? parsed.customUrl : null,
        );
        return;
      }
      applyBackground(DEFAULT_BACKGROUND_CHOICE, DEFAULT_BACKGROUND_SIZE);
      return;
    }
  } catch {

  }
  applyBackground(DEFAULT_BACKGROUND_CHOICE, DEFAULT_BACKGROUND_SIZE);
}

export interface BackgroundData {
  choice: BackgroundChoice;
  backgroundSize: BackgroundSize;
  customUrl: string | null;
}


export function useBackgroundData() {
  return useQuery({
    queryKey: ["background"],
    queryFn: async (): Promise<BackgroundData> => await api.getBackground({}),
  });
}


export function useBackgroundSync() {
  const q = useBackgroundData();
  useEffect(() => {
    if (q.data) applyBackground(q.data.choice, q.data.backgroundSize, q.data.customUrl);
  }, [q.data]);
  return q.data ?? null;
}
