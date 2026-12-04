import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";


export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function hsvToRgb({ h, s, v }: Hsv): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let rgb: [number, number, number];
  if (hh < 60) rgb = [c, x, 0];
  else if (hh < 120) rgb = [x, c, 0];
  else if (hh < 180) rgb = [0, c, x];
  else if (hh < 240) rgb = [0, x, c];
  else if (hh < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return {
    r: Math.round((rgb[0] + m) * 255),
    g: Math.round((rgb[1] + m) * 255),
    b: Math.round((rgb[2] + m) * 255),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const part = (n: number) =>
    Math.min(255, Math.max(0, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

export function hsvToHex(hsv: Hsv): string {
  const { r, g, b } = hsvToRgb(hsv);
  return rgbToHex(r, g, b);
}

export function hexToHsv(hex: string): Hsv {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return {
    h: ((h % 360) + 360) % 360,
    s: max === 0 ? 0 : d / max,
    v: max,
  };
}


function normalizeHex(text: string): string | null {
  let t = text.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(t)) t = t.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(t)) return null;
  return `#${t.toLowerCase()}`;
}

export interface PickerAdjustLabels {
  groupLabel: string;
  opacityLabel: string;

  blurLabel?: string;
  hint?: string;
}

const HEADER_ADJUST_LABELS: PickerAdjustLabels = {
  groupLabel: "Header opacity and blur",
  opacityLabel: "Header opacity",
  blurLabel: "Header blur",
};

export function ColorPicker({
  value,
  onChange,
  opacity,
  blur,
  onOpacityChange,
  onBlurChange,
  adjustLabels = HEADER_ADJUST_LABELS,
}: {
  value: string;
  onChange: (hex: string) => void;

  opacity?: number;

  blur?: number;
  onOpacityChange?: (value: number) => void;
  onBlurChange?: (value: number) => void;

  adjustLabels?: PickerAdjustLabels;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [hexText, setHexText] = useState(value);
  const [rgbText, setRgbText] = useState(() => {
    const { r, g, b } = hsvToRgb(hexToHsv(value));
    return { r: String(r), g: String(g), b: String(b) };
  });
  const hexFocus = useRef(false);
  const rgbFocus = useRef(false);
  const svDrag = useRef(false);
  const hueDrag = useRef(false);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    if (value.toLowerCase() !== hsvToHex(hsv)) setHsv(hexToHsv(value));

  }, [value]);

  useEffect(() => {
    if (!hexFocus.current) setHexText(hsvToHex(hsv));
    if (!rgbFocus.current) {
      const { r, g, b } = hsvToRgb(hsv);
      setRgbText({ r: String(r), g: String(g), b: String(b) });
    }
  }, [hsv]);

  const apply = (next: Hsv) => {
    setHsv(next);
    onChange(hsvToHex(next));
  };

  const applyFromPointer = (
    e: PointerEvent<HTMLDivElement>,
    el: HTMLDivElement | null,
    kind: "sv" | "hue",
  ) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clamp01((e.clientX - rect.left) / rect.width);
    if (kind === "hue") {
      apply({ ...hsv, h: x * 360 });
    } else {
      const y = clamp01((e.clientY - rect.top) / rect.height);
      apply({ ...hsv, s: x, v: 1 - y });
    }
  };

  const rgb = hsvToRgb(hsv);
  const hex = hsvToHex(hsv);
  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  const onHexText = (text: string) => {
    setHexText(text);
    const norm = normalizeHex(text);
    if (norm) apply(hexToHsv(norm));
  };

  const onRgbText = (channel: "r" | "g" | "b", text: string) => {
    const next = { ...rgbText, [channel]: text };
    setRgbText(next);
    const nums = [next.r, next.g, next.b].map((t) => Number.parseInt(t, 10));
    if (nums.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)) {
      apply(hexToHsv(rgbToHex(nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0)));
    }
  };

  const onSvKeys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === "ArrowLeft") apply({ ...hsv, s: clamp01(hsv.s - step) });
    else if (e.key === "ArrowRight") apply({ ...hsv, s: clamp01(hsv.s + step) });
    else if (e.key === "ArrowUp") apply({ ...hsv, v: clamp01(hsv.v + step) });
    else if (e.key === "ArrowDown") apply({ ...hsv, v: clamp01(hsv.v - step) });
    else return;
    e.preventDefault();
  };

  const onHueKeys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 15 : 3;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") apply({ ...hsv, h: (hsv.h - step + 360) % 360 });
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") apply({ ...hsv, h: (hsv.h + step) % 360 });
    else return;
    e.preventDefault();
  };

  return (
    <div className="cp">
      <div
        ref={svRef}
        className="cp-sv"
        style={{
          background: `linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, rgba(255,255,255,0)), ${hueColor}`,
        }}
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
        onPointerDown={(e) => {
          svDrag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          applyFromPointer(e, svRef.current, "sv");
        }}
        onPointerMove={(e) => {
          if (svDrag.current) applyFromPointer(e, svRef.current, "sv");
        }}
        onPointerUp={() => {
          svDrag.current = false;
        }}
        onPointerCancel={() => {
          svDrag.current = false;
        }}
        onKeyDown={onSvKeys}
      >
        <span
          className="cp-sv-thumb"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }}
          aria-hidden="true"
        />
      </div>

      <div
        ref={hueRef}
        className="cp-hue"
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onPointerDown={(e) => {
          hueDrag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          applyFromPointer(e, hueRef.current, "hue");
        }}
        onPointerMove={(e) => {
          if (hueDrag.current) applyFromPointer(e, hueRef.current, "hue");
        }}
        onPointerUp={() => {
          hueDrag.current = false;
        }}
        onPointerCancel={() => {
          hueDrag.current = false;
        }}
        onKeyDown={onHueKeys}
      >
        <span
          className="cp-hue-thumb"
          style={{ left: `${(hsv.h / 360) * 100}%`, background: hueColor }}
          aria-hidden="true"
        />
      </div>

      <div className="cp-fields">
        <span className="cp-now" style={{ background: hex }} aria-hidden="true" />
        <label className="cp-hex">
          <span>Hex</span>
          <input
            type="text"
            aria-label="Hex color code"
            value={hexText}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onFocus={() => {
              hexFocus.current = true;
            }}
            onBlur={() => {
              hexFocus.current = false;
              setHexText(hex);
            }}
            onChange={(e) => onHexText(e.target.value)}
          />
        </label>
        {(["r", "g", "b"] as const).map((channel) => (
          <label key={channel} className="cp-rgb">
            <span>{channel.toUpperCase()}</span>
            <input
              type="number"
              aria-label={`${channel === "r" ? "Red" : channel === "g" ? "Green" : "Blue"} value 0 to 255`}
              min={0}
              max={255}
              value={rgbText[channel]}
              onFocus={() => {
                rgbFocus.current = true;
              }}
              onBlur={() => {
                rgbFocus.current = false;
                setRgbText({ r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) });
              }}
              onChange={(e) => onRgbText(channel, e.target.value)}
            />
          </label>
        ))}
      </div>

      {opacity !== undefined && (
        <div className="cp-adjust" role="group" aria-label={adjustLabels.groupLabel}>
          <div className="cp-slider-row">
            <div className="cp-slider-head">
              <label htmlFor="cp-opacity">Opacity</label>
              <span className="cp-slider-val">{Math.round(opacity)}%</span>
            </div>
            <input
              id="cp-opacity"
              type="range"
              min={0}
              max={100}
              step={1}
              value={opacity}
              aria-label={adjustLabels.opacityLabel}
              onChange={(e) => onOpacityChange?.(Number(e.target.value))}
            />
            <div className="cp-slider-scale" aria-hidden="true">
              <span>Transparent</span>
              <span>Opaque</span>
            </div>
          </div>
          {blur !== undefined && (
            <div className="cp-slider-row">
              <div className="cp-slider-head">
                <label htmlFor="cp-blur">Blur</label>
                <span className="cp-slider-val">{Math.round(blur)} px</span>
              </div>
              <input
                id="cp-blur"
                type="range"
                min={0}
                max={40}
                step={1}
                value={blur}
                aria-label={adjustLabels.blurLabel}
                onChange={(e) => onBlurChange?.(Number(e.target.value))}
              />
              <div className="cp-slider-scale" aria-hidden="true">
                <span>Sharp</span>
                <span>Frosted</span>
              </div>
            </div>
          )}
          {adjustLabels.hint && <p className="cp-adjust-hint">{adjustLabels.hint}</p>}
        </div>
      )}
    </div>
  );
}
