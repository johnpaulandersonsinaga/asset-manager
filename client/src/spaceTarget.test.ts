import { beforeEach, describe, expect, test } from "bun:test";

const ANDROID_WV =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

type Env = { ua: string; w: number; h: number; hash?: string; search?: string };


async function load(env: Env) {
  const g = globalThis as Record<string, unknown>;
  g["window"] = {
    location: { hash: env.hash ?? "", search: env.search ?? "" },
    innerWidth: env.w,
    innerHeight: env.h,
  };
  Object.defineProperty(globalThis, "navigator", { value: { userAgent: env.ua }, configurable: true });
  const styleEls: unknown[] = [];
  g["document"] = {
    documentElement: { dataset: {} as Record<string, string> },
    head: { prepend: (el: unknown) => styleEls.push(el) },
    createElement: () => ({ id: "", textContent: "" }),
  };
  return (await import(`./spaceTarget.ts?case=${Math.random()}`)) as typeof import("./spaceTarget");
}

describe("Android widget snapshot detection", () => {
  beforeEach(() => {
    delete (globalThis as Record<string, unknown>)["window"];
  });

  test("2x2 widget slot (~160x160) is a snapshot and sized small", async () => {
    const m = await load({ ua: ANDROID_WV, w: 160, h: 160 });
    expect(m.isWidgetSnapshotRender()).toBe(true);
    expect(m.snapshotWidgetSize()).toBe("small");
  });

  test("4x2 widget slot (~350x160) is a snapshot and sized medium", async () => {
    const m = await load({ ua: ANDROID_WV, w: 350, h: 160 });
    expect(m.isWidgetSnapshotRender()).toBe(true);
    expect(m.snapshotWidgetSize()).toBe("medium");
  });

  test("4x4 widget slot (~350x350) is a snapshot and sized large", async () => {
    const m = await load({ ua: ANDROID_WV, w: 350, h: 350 });
    expect(m.isWidgetSnapshotRender()).toBe(true);
    expect(m.snapshotWidgetSize()).toBe("large");
  });

  test("the real app in portrait is never mistaken for a widget", async () => {
    for (const [w, h] of [
      [360, 740],
      [412, 780],
      [390, 844],
      [320, 568],
    ] as const) {
      const m = await load({ ua: ANDROID_WV, w, h });
      expect(m.isWidgetSnapshotRender()).toBe(false);
    }
  });

  test("only Android System WebView is treated as a snapshot host", async () => {
    const m = await load({ ua: ANDROID_CHROME, w: 350, h: 160 });
    expect(m.isWidgetSnapshotRender()).toBe(false);
  });

  test("a not-yet-laid-out (0x0) WebView defers instead of guessing", async () => {
    const m = await load({ ua: ANDROID_WV, w: 0, h: 0 });
    expect(m.viewportNotLaidOut()).toBe(true);
    expect(m.isWidgetSnapshotRender()).toBe(false);
    const ready = await load({ ua: ANDROID_WV, w: 350, h: 160 });
    expect(ready.viewportNotLaidOut()).toBe(false);
  });
});

describe("host parameters", () => {
  test("reads the widget view from the URL hash", async () => {
    const m = await load({
      ua: ANDROID_CHROME,
      w: 400,
      h: 300,
      hash: "#hatch_view=widget&hatch_size=medium&hatch_instance=abc",
    });
    expect(m.spaceView).toBe("widget");
    expect(m.widgetSize).toBe("medium");
    expect(m.widgetInstance).toBe("abc");
  });

  test("also accepts the flags in the query string (some Android hosts)", async () => {
    const m = await load({
      ua: ANDROID_CHROME,
      w: 400,
      h: 300,
      search: "?hatch_view=widget&hatch_size=large",
    });
    expect(m.spaceView).toBe("widget");
    expect(m.widgetSize).toBe("large");
  });

  test("the hash wins when a key appears in both places", async () => {
    const m = await load({
      ua: ANDROID_CHROME,
      w: 400,
      h: 300,
      hash: "#hatch_view=widget&hatch_size=small",
      search: "?hatch_size=large",
    });
    expect(m.widgetSize).toBe("small");
  });

  test("no flags means the normal app", async () => {
    const m = await load({ ua: ANDROID_CHROME, w: 400, h: 800 });
    expect(m.spaceView).toBe("app");
    expect(m.widgetSize).toBeNull();
  });
});
