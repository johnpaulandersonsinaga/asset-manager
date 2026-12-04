const TARGETS = ".nav-shell, .nav-add, .pf-head, .hero, .msg, .pf-countbar";
const SVG_NS = "http://www.w3.org/2000/svg";
const MAX_MAP_SIDE = 256;

interface Spec {

  radius: number | null;

  bezel: number;

  bottomOnly: boolean;


  openTop?: boolean;
}


function specFor(el: Element, w: number, h: number): Spec {
  if (el.classList.contains("nav-shell") || el.classList.contains("nav-add")) {
    return { radius: null, bezel: 28, bottomOnly: false };
  }
  if (el.classList.contains("hero")) {
    return { radius: 0, bezel: 44, bottomOnly: true };
  }
  if (el.classList.contains("pf-head")) {
    const r = parseFloat(getComputedStyle(el).borderBottomLeftRadius) || 0;
    return { radius: r, bezel: 34, bottomOnly: false, openTop: true };
  }


  const cssRadius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const bezel = Math.min(28, Math.max(10, Math.min(w, h) * 0.5));
  return { radius: cssRadius, bezel, bottomOnly: false };
}


const scaleFor = (spec: Spec): number => spec.bezel * 0.85;


export function buildMapPixels(
  w: number,
  h: number,
  mw: number,
  mh: number,
  spec: Spec,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(mw * mh * 4);
  const k = mw / w;
  const hw = w / 2;


  const ext = spec.openTop ? 200 : 0;
  const hh = (h + ext) / 2;
  const cy = h - hh;
  const r = spec.radius === null ? Math.min(hw, hh) : Math.min(spec.radius, hw, hh);
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const X = (x + 0.5) / k;
      const Y = (y + 0.5) / k;
      let d: number;
      let nx: number;
      let ny: number;
      if (spec.bottomOnly) {
        d = h - Y;
        nx = 0;
        ny = -1;
      } else {
        const px = X - hw;
        const py = Y - cy;
        const qx = Math.abs(px) - (hw - r);
        const qy = Math.abs(py) - (hh - r);
        const sx = px < 0 ? -1 : 1;
        const sy = py < 0 ? -1 : 1;
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(qx, qy) || 1;
          d = r - len;
          nx = (-sx * qx) / len;
          ny = (-sy * qy) / len;
        } else if (qx > qy) {
          d = r - qx;
          nx = -sx;
          ny = 0;
        } else {
          d = r - qy;
          nx = 0;
          ny = -sy;
        }
      }
      const t = Math.min(1, Math.max(0, 1 - d / spec.bezel));
      const m = t * t;
      const i = (y * mw + x) * 4;
      out[i] = 128 + 127 * nx * m;
      out[i + 1] = 128 + 127 * ny * m;
      out[i + 2] = 128;
      out[i + 3] = 255;
    }
  }
  return out;
}

function isChromium(): boolean {
  const ua = navigator.userAgent;
  return /Chrome\//.test(ua) && !/CriOS|FxiOS/.test(ua);
}

interface Entry {
  id: string;
  filter: SVGFilterElement;
  w: number;
  h: number;
  blur: string;
}

let started = false;

export function initLiquidGlass(): void {
  if (started || typeof document === "undefined" || !isChromium()) return;
  started = true;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  const defs = document.createElementNS(SVG_NS, "defs");
  svg.appendChild(defs);
  document.body.appendChild(svg);
  document.documentElement.classList.add("lg-ok");

  const entries = new Map<Element, Entry>();
  let seq = 0;

  const blurOf = (el: HTMLElement): string => {
    const inline = el.style.backdropFilter || el.style.getPropertyValue("-webkit-backdrop-filter");
    const m = /blur\(([\d.]+)px\)/.exec(inline);
    if (m) return `${m[1]}px`;
    return inline === "none" ? "0px" : "";
  };

  const sync = (el: HTMLElement): void => {
    const rect = el.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w < 4 || h < 4) return;
    let e = entries.get(el);
    if (!e) {
      const id = `lg-${++seq}`;
      const filter = document.createElementNS(SVG_NS, "filter");
      filter.setAttribute("id", id);
      filter.setAttribute("filterUnits", "userSpaceOnUse");
      filter.setAttribute("color-interpolation-filters", "sRGB");
      const img = document.createElementNS(SVG_NS, "feImage");
      img.setAttribute("x", "0");
      img.setAttribute("y", "0");
      img.setAttribute("preserveAspectRatio", "none");
      img.setAttribute("result", "map");
      const disp = document.createElementNS(SVG_NS, "feDisplacementMap");
      disp.setAttribute("in", "SourceGraphic");
      disp.setAttribute("in2", "map");
      disp.setAttribute("xChannelSelector", "R");
      disp.setAttribute("yChannelSelector", "G");
      filter.append(img, disp);
      defs.appendChild(filter);
      e = { id, filter, w: 0, h: 0, blur: "" };
      entries.set(el, e);
    }
    if (e.w !== w || e.h !== h) {
      const spec = specFor(el, w, h);
      const k = Math.min(1, MAX_MAP_SIDE / Math.max(w, h));
      const mw = Math.max(2, Math.round(w * k));
      const mh = Math.max(2, Math.round(h * k));
      const canvas = document.createElement("canvas");
      canvas.width = mw;
      canvas.height = mh;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const data = ctx.createImageData(mw, mh);
      data.data.set(buildMapPixels(w, h, mw, mh, spec));
      ctx.putImageData(data, 0, 0);
      const url = canvas.toDataURL("image/png");
      const img = e.filter.querySelector("feImage") as SVGElement;
      const disp = e.filter.querySelector("feDisplacementMap") as SVGElement;
      e.filter.setAttribute("x", "0");
      e.filter.setAttribute("y", "0");
      e.filter.setAttribute("width", String(w));
      e.filter.setAttribute("height", String(h));
      img.setAttribute("width", String(w));
      img.setAttribute("height", String(h));
      img.setAttribute("href", url);
      disp.setAttribute("scale", String(scaleFor(spec)));
      e.w = w;
      e.h = h;
      el.style.setProperty("--lg-filter", `url(#${e.id})`);
      el.classList.add("lg-glass");
    }
    const blur = blurOf(el);
    if (blur !== e.blur) {
      e.blur = blur;
      if (blur) el.style.setProperty("--lg-blur", blur);
      else el.style.removeProperty("--lg-blur");
    }
  };

  const resizeObs = new ResizeObserver((list) => {
    for (const it of list) sync(it.target as HTMLElement);
  });
  const styleObs = new MutationObserver((list) => {
    for (const m of list) sync(m.target as HTMLElement);
  });

  const scan = (): void => {
    for (const [el, e] of entries) {
      if (!el.isConnected) {
        e.filter.remove();
        entries.delete(el);
        resizeObs.unobserve(el);
      }
    }
    document.querySelectorAll<HTMLElement>(TARGETS).forEach((el) => {
      if (entries.has(el)) return;
      sync(el);
      resizeObs.observe(el);
      styleObs.observe(el, { attributes: true, attributeFilter: ["style"] });
    });
  };

  let queued = false;
  const queue = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      scan();
    });
  };
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
  queue();
}
