export type SpaceTarget = "tv";
export type SpaceView = "app" | "widget";


export type WidgetSize = "small" | "medium" | "large" | "watch" | "watch_round";

const WIDGET_SIZES: readonly WidgetSize[] = ["small", "medium", "large", "watch", "watch_round"];


function readParams(): URLSearchParams {
  const merged = new URLSearchParams(window.location.search);
  new URLSearchParams(window.location.hash.replace(/^#\/?/, "")).forEach((value, key) => {
    merged.set(key, value);
  });
  return merged;
}

const params = readParams();

export const spaceTarget: SpaceTarget | null = params.get("hatch_target") === "tv" ? "tv" : null;

export const spaceView: SpaceView = params.get("hatch_view") === "widget" ? "widget" : "app";


export const widgetId: string | null =
  spaceView === "widget" ? (params.get("hatch_widget") ?? "default") : null;

export const widgetInstance: string | null =
  spaceView === "widget" ? params.get("hatch_instance") : null;

export const widgetSize: WidgetSize | null =
  spaceView === "widget"
    ? (WIDGET_SIZES.find((size) => size === params.get("hatch_size")) ?? "small")
    : null;

const root = document.documentElement;
if (spaceTarget) root.dataset.hatchTarget = spaceTarget;
root.dataset.hatchView = spaceView;
if (widgetId) root.dataset.hatchWidget = widgetId;
if (widgetSize) root.dataset.hatchSize = widgetSize;


export function isAndroidWebView(): boolean {
  return /; wv\)/.test(navigator.userAgent);
}


const MIN_SNAPSHOT_WIDTH = 100;


export function isWidgetSnapshotRender(): boolean {
  if (!isAndroidWebView()) return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return w >= MIN_SNAPSHOT_WIDTH && h > 0 && h < 600 && h <= w * 1.25;
}


export function viewportNotLaidOut(): boolean {
  return isAndroidWebView() && (window.innerWidth === 0 || window.innerHeight === 0);
}


export function snapshotWidgetSize(): WidgetSize {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (h >= 300 && w <= 420) return "large";
  if (w >= 300) return "medium";
  return "small";
}


if (spaceView === "widget") {
  const style = document.createElement("style");
  style.id = "hatch-widget-background";
  style.textContent =
    'html[data-hatch-view="widget"] { --bg: transparent; background: transparent; }\n' +
    'html[data-hatch-view="widget"] body { background: transparent; }';
  document.head.prepend(style);
}
