import { useEffect, useState, type ReactNode } from "react";
import type { RefRow } from "../../server/src/engine";


export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="ax-wrap" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ax-bg" onClick={onClose} />
      <div className="ax-card" onClick={(e) => e.stopPropagation()}>
        <div className="ax-head">
          <h2>{title}</h2>
          <button type="button" aria-label="Close" className="ax-x" onClick={onClose}>
            <IconClose size={20} />
          </button>
        </div>
        <div className="ax-body">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title="Confirm" onClose={onCancel}>
      <p style={{ fontSize: ".9rem", lineHeight: 1.5 }}>{message}</p>
      <div className="ax-btns">
        <button type="button" className="ax-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="ax-btn danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: "block", minWidth: 0 }}>
      <span className="ax-lbl">{label}</span>
      {children}
    </label>
  );
}


export const inputCls = "";
export const inputStyle = {} as const;

export function ExchangeSelect({
  refTable,
  value,
  onChange,
  ariaLabel,
}: {
  refTable: RefRow[];
  value: string;
  onChange: (mic: string) => void;
  ariaLabel: string;
}) {


  const rows = [...refTable].sort(
    (a, b) =>
      a.exchange.localeCompare(b.exchange, undefined, { sensitivity: "base" }) ||
      a.mic.localeCompare(b.mic),
  );
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Select exchange…</option>
      {rows.map((r) => (
        <option key={r.mic} value={r.mic}>
          {r.exchange} ({r.mic})
        </option>
      ))}
    </select>
  );
}

export const NOTICE_DURATION_MS = 3000;

export function Notice({ text, kind }: { text: string; kind: "error" | "ok" | "info" }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    setVisible(true);
    if (!text) return;
    const id = window.setTimeout(() => setVisible(false), NOTICE_DURATION_MS);
    return () => window.clearTimeout(id);
  }, [text, kind]);
  if (!text || !visible) return null;
  return (
    <div className={`msg ${kind}`} role={kind === "error" ? "alert" : "status"}>
      {text}
    </div>
  );
}


type IconProps = { size?: number };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function IconHome({ size = 22 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="1.8">
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9.5h13V10" />
      <path d="M10 19.5v-5h4v5" />
    </svg>
  );
}
export function IconList({ size = 22 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="1.8">
      <line x1="8" x2="21" y1="6" y2="6" />
      <line x1="8" x2="21" y1="12" y2="12" />
      <line x1="8" x2="21" y1="18" y2="18" />
      <line x1="3" x2="3.01" y1="6" y2="6" />
      <line x1="3" x2="3.01" y1="12" y2="12" />
      <line x1="3" x2="3.01" y1="18" y2="18" />
    </svg>
  );
}

export function IconFileClock({ size = 22 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="1.8">
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M16 22h2a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3" />
      <circle cx="8" cy="16" r="6" />
      <path d="M8 13.5V16l1.8 1.2" />
    </svg>
  );
}
export function IconSettings({ size = 22 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="1.8">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
export function IconPlus({ size = 28 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2.4">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
export function IconEye({ size = 18 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="1.8">
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
export function IconEyeOff({ size = 18 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="1.8">
      <path d="M3 3l18 18" />
      <path d="M10.6 5.7A10 10 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3.2 3.9M6.5 7.2A17 17 0 0 0 2 12s3.6 6.5 10 6.5c1.5 0 2.8-.3 4-.9" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

export function RefreshLoader({ animating = false }: { animating?: boolean }) {
  return (
    <span className={"rload" + (animating ? " anim" : "")} aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} style={{ animationDelay: `${i * 0.25}s` }} />
      ))}
    </span>
  );
}
export function IconGrip({ size = 18 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="none"
      aria-hidden="true"
    >
      <circle cx="9" cy="6" r="1.7" />
      <circle cx="15" cy="6" r="1.7" />
      <circle cx="9" cy="12" r="1.7" />
      <circle cx="15" cy="12" r="1.7" />
      <circle cx="9" cy="18" r="1.7" />
      <circle cx="15" cy="18" r="1.7" />
    </svg>
  );
}
export function IconChev({ size = 16 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}
export function IconCheck({ size = 18 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2.2">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}
export function IconTrash({ size = 18 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}
export function IconPencil({ size = 18 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}
export function IconSearch({ size = 18 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
export function IconClose({ size = 14 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

export function printReport(doc: {
  fileName: string;
  title: string;
  meta?: string;
  head: string[];
  rows: (string | number | null | undefined)[][];

  rightCols?: number[];
}) {
  const esc = (v: string | number | null | undefined) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const right = new Set(doc.rightCols ?? []);
  const headHtml = doc.head
    .map((h, i) => `<th${right.has(i) ? ' class="r"' : ""}>${esc(h)}</th>`)
    .join("");
  const bodyHtml = doc.rows
    .map(
      (r) =>
        "<tr>" +
        r.map((c, i) => `<td${right.has(i) ? ' class="r"' : ""}>${esc(c)}</td>`).join("") +
        "</tr>",
    )
    .join("\n");
  const generated = new Date().toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(doc.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #111; margin: 24px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #555; font-size: 12.5px; margin-bottom: 16px; }
  table { border-collapse: collapse; width: 100%; font-size: 12.5px; }
  th, td { border: 1px solid #c9ced6; padding: 5px 8px; text-align: left; vertical-align: top; }
  th { background: #eef1f5; }
  td.r, th.r { text-align: right; font-variant-numeric: tabular-nums; }
  tbody tr:nth-child(even) { background: #f7f8fa; }
  .bar { margin-bottom: 16px; }
  .bar button { font: inherit; font-size: 14px; font-weight: 600; padding: 10px 22px; border: 1.5px solid rgba(255,255,255,.95); border-radius: 999px; background: radial-gradient(130% 100% at 50% -35%, rgba(255,255,255,.55), rgba(255,255,255,.16) 48%, rgba(255,255,255,0) 66%), linear-gradient(180deg, rgba(255,255,255,.3) 0%, rgba(255,255,255,.1) 45%, rgba(0,0,0,.04) 52%, rgba(0,0,0,.2) 100%), #0d8a6d; box-shadow: 0 4px 10px rgba(10,20,40,.22), inset 0 1px 1px rgba(255,255,255,.85), inset 0 -7px 10px rgba(0,0,0,.14); color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.35); cursor: pointer; }
  @media print { .bar { display: none; } body { margin: 0; } }
</style>
</head>
<body>
<div class="bar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
<h1>${esc(doc.title)}</h1>
<div class="meta">${esc(doc.meta ? doc.meta + " · " : "")}Generated ${esc(generated)} · ${doc.rows.length} row(s)</div>
<table>
<thead><tr>${headHtml}</tr></thead>
<tbody>
${bodyHtml}
</tbody>
</table>
<script>window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 60); });</script>
</body>
</html>`;
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = doc.fileName;
    a.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function IconPrint({ size = 19 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  );
}
export function IconDownload({ size = 19 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
export function IconMoreVertical({ size = 20 }: IconProps) {
  return (
    <svg {...base} width={size} height={size} strokeWidth="2.6">
      <circle cx="12" cy="5" r="0.6" />
      <circle cx="12" cy="12" r="0.6" />
      <circle cx="12" cy="19" r="0.6" />
    </svg>
  );
}
