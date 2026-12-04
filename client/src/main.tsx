import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./ErrorBoundary";
import "./theme.css";

import { applyStoredBackground } from "./background";

import {
isWidgetSnapshotRender,
snapshotWidgetSize,
spaceView,
viewportNotLaidOut,
} from "./spaceTarget";
import { initLiquidGlass } from "./liquidGlass";
import { Widget } from "./Widget";

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}


const layoutPendingAtLoad = viewportNotLaidOut();
const snapshotAtLoad = !layoutPendingAtLoad && isWidgetSnapshotRender();
if (snapshotAtLoad) {
  document.documentElement.classList.add("widget-snapshot");
}
if (spaceView !== "widget" && !snapshotAtLoad && !layoutPendingAtLoad) {
  applyStoredBackground();
}


const LAYOUT_WAIT_MS = 3000;

function Root() {
  const [pending, setPending] = useState(layoutPendingAtLoad);
  const [snapshot, setSnapshot] = useState(snapshotAtLoad);


  useEffect(() => {
    if (!pending) return;
    const started = Date.now();
    let done = false;
    const settle = () => {
      if (done) return;
      const waitedOut = Date.now() - started >= LAYOUT_WAIT_MS;
      if (viewportNotLaidOut() && !waitedOut) return;
      done = true;
      const snap = isWidgetSnapshotRender();
      if (!snap && spaceView !== "widget") applyStoredBackground();
      setSnapshot(snap);
      setPending(false);
    };
    const timer = window.setInterval(settle, 100);
    window.addEventListener("resize", settle);
    return () => {
      done = true;
      window.clearInterval(timer);
      window.removeEventListener("resize", settle);
    };
  }, [pending]);


  useEffect(() => {
    if (!snapshot) return;
    const exit = () => setSnapshot(false);
    window.addEventListener("pointerdown", exit);
    window.addEventListener("keydown", exit);
    return () => {
      window.removeEventListener("pointerdown", exit);
      window.removeEventListener("keydown", exit);
    };
  }, [snapshot]);

  useEffect(() => {
    document.documentElement.classList.toggle("widget-snapshot", snapshot);
  }, [snapshot]);


  useEffect(() => {
    if (spaceView !== "widget" && !pending && !snapshot) initLiquidGlass();
  }, [pending, snapshot]);

  let view;
  if (spaceView === "widget") {
    view = (
      <ErrorBoundary label="widget" compact>
        <Widget />
      </ErrorBoundary>
    );
  } else if (pending) {
    view = null;
  } else if (snapshot) {
    view = (
      <ErrorBoundary label="widget" compact>
        <Widget snapshotSize={snapshotWidgetSize()} />
      </ErrorBoundary>
    );
  } else {
    view = (
      <ErrorBoundary label="app">
        <App />
      </ErrorBoundary>
    );
  }

  return (
    <QueryClientProvider client={spaceQueryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        {view}
      </div>
    </QueryClientProvider>
  );
}

createRoot(rootEl).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
