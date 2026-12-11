const TARGETS = ".nav-shell, .nav-add, .pf-head, .hero, .msg, .lg-label-tab";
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
  if (el.classList.contains("hero") || el.classList.contains("pf-head")) {
    return { radius: 0, bezel: 44, bottomOnly: true };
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

/**
 * Real bevel for the header labels. Everything is derived from the glyph
 * alpha, so shadows land only OUTSIDE the letters and highlights only on
 * their inner edges. The translucent glass fill is never muddied.
 */
function buildEmbossFilter(): SVGFilterElement {
  const f = document.createElementNS(SVG_NS, "filter");
  f.setAttribute("id", "hdr-emboss");
  f.setAttribute("x", "-6%");
  f.setAttribute("y", "-40%");
  f.setAttribute("width", "112%");
  f.setAttribute("height", "180%");
  f.setAttribute("color-interpolation-filters", "sRGB");
  f.innerHTML = `
    <feOffset in="SourceAlpha" dx="1" dy="1.4" result="so"/>
    <feGaussianBlur in="so" stdDeviation="1.1" result="sb"/>
    <feComposite in="sb" in2="SourceAlpha" operator="out" result="sOut"/>
    <feFlood flood-color="#000" flood-opacity="0.45"/>
    <feComposite in2="sOut" operator="in" result="dropShadow"/>

    <feOffset in="SourceAlpha" dx="-1" dy="-1.2" result="up"/>
    <feComposite in="SourceAlpha" in2="up" operator="out" result="edgeLo"/>
    <feGaussianBlur in="edgeLo" stdDeviation="0.35" result="edgeLoB"/>
    <feFlood flood-color="#000" flood-opacity="0.38"/>
    <feComposite in2="edgeLoB" operator="in" result="innerDark"/>

    <feOffset in="SourceAlpha" dx="1" dy="1.2" result="dn"/>
    <feComposite in="SourceAlpha" in2="dn" operator="out" result="edgeHi"/>
    <feGaussianBlur in="edgeHi" stdDeviation="0.3" result="edgeHiB"/>
    <feFlood flood-color="#fff" flood-opacity="0.85"/>
    <feComposite in2="edgeHiB" operator="in" result="innerLight"/>

    <feGaussianBlur in="SourceAlpha" stdDeviation="0.9" result="bump"/>
    <feSpecularLighting in="bump" surfaceScale="3.2" specularConstant="0.75"
      specularExponent="26" lighting-color="#fff" result="spec">
      <feDistantLight azimuth="235" elevation="48"/>
    </feSpecularLighting>
    <feComposite in="spec" in2="SourceAlpha" operator="in" result="gloss"/>

    <feMerge>
      <feMergeNode in="dropShadow"/>
      <feMergeNode in="SourceGraphic"/>
      <feMergeNode in="innerDark"/>
      <feMergeNode in="innerLight"/>
      <feMergeNode in="gloss"/>
    </feMerge>`;
  return f;
}

function isChromium(): boolean {
  const ua = navigator.userAgent;
  return /Chrome\//.test(ua) && !/CriOS|FxiOS/.test(ua);
}

// backdrop-filter: url(...) is not supported in every Android WebView.
// There the .lg-glass declaration would be dropped/invalid and could
// take the element's normal backdrop blur/saturation down with it, so
// only apply the liquid backdrop where url() actually works; elsewhere
// header/navbar fall back to their setting-driven blur/saturate (at
// 0% / 0px that is fully transparent, showing what is beneath).
function supportsBackdropUrl(): boolean {
  return (
    typeof CSS !== "undefined" &&
    (CSS.supports("backdrop-filter", "url(#lg)") ||
      CSS.supports("-webkit-backdrop-filter", "url(#lg)"))
  );
}

interface Entry {
  id: string;
  filter: SVGFilterElement;
  disp: SVGElement;
  baseScale: number;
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
  defs.appendChild(buildEmbossFilter());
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
      e = { id, filter, disp, baseScale: 0, w: 0, h: 0, blur: "" };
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
      e.filter.setAttribute("x", "0");
      e.filter.setAttribute("y", "0");
      e.filter.setAttribute("width", String(w));
      e.filter.setAttribute("height", String(h));
      img.setAttribute("width", String(w));
      img.setAttribute("height", String(h));
      img.setAttribute("href", url);
      e.baseScale = scaleFor(spec);
      e.w = w;
      e.h = h;
      el.style.setProperty("--lg-filter", `url(#${e.id})`);
      if (supportsBackdropUrl()) el.classList.add("lg-glass");
    }
    // Displacement stays at full strength for every glass element,
    // header included: at 0% opacity / 0px blur the header band keeps
    // its liquid-glass shape and refraction like the navbar, only its
    // saturation tint follows the setting (see --header-sat).
    e.disp.setAttribute("scale", String(e.baseScale));
    const blur = blurOf(el);
    if (blur !== e.blur) {
      e.blur = blur;
      if (blur) el.style.setProperty("--lg-blur", blur);
      else el.style.removeProperty("--lg-blur");
    }
  };

  // While a panel slides, the header resizes every frame. Rebuilding the
  // displacement map (canvas + PNG encode) per frame makes the slide stutter,
  // so resizes are coalesced and applied once the size has settled.
  const pendingResize = new Map<HTMLElement, number>();
  const resizeObs = new ResizeObserver((list) => {
    for (const it of list) {
      const el = it.target as HTMLElement;
      if (!entries.has(el)) {
        sync(el);
        continue;
      }
      const prev = pendingResize.get(el);
      if (prev !== undefined) window.clearTimeout(prev);
      pendingResize.set(
        el,
        window.setTimeout(() => {
          pendingResize.delete(el);
          if (el.isConnected) sync(el);
        }, 140),
      );
    }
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
