import { useCallback, useEffect, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { headerBarStyle, useHeaderSettings } from "./headerColors";

export function usePanelToggle(key: string): [boolean, () => void] {
  const [open, setOpen] = useState<boolean>(false);
  useEffect(() => {
    try {
      window.localStorage.removeItem(`tj_hdr_panel_v2:${key}`);
      window.localStorage.removeItem(`tj_hdr_panel:${key}`);
    } catch {
    }
  }, [key]);
  const toggle = useCallback(() => {
    setOpen((o) => !o);
  }, []);
  return [open, toggle];
}

export const PANEL_ANIM_MS = 620;

export function PageHead({
  title,
  panelId,
  open,
  onToggle,
  children,
}: {
  title: string;
  panelId: string;
  open: boolean;
  onToggle: () => void;
  children?: ReactNode;
}) {
  const headerSettings = useHeaderSettings();
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onToggle();
    }
  };
  const onClick = (e: MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest(".hdx")) return;
    onToggle();
  };
  return (
    <header
      className={"pf-head pf-head-panel" + (open ? " is-open" : "")}
      style={headerBarStyle(headerSettings)}
      onClick={onClick}
    >
      {children != null && (
        <Collapse id={panelId} open={open}>
          {children}
        </Collapse>
      )}
      <div
        className="pf-head-strip"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-controls={panelId}
        onKeyDown={onKeyDown}
      >
        <div className="pf-head-title">{title}</div>
      </div>
    </header>
  );
}

export function Collapse({
  id,
  open,
  children,
}: {
  id: string;
  open: boolean;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setShown(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), PANEL_ANIM_MS);
    return () => window.clearTimeout(t);
  }, [open]);
  if (!mounted) return null;
  return (
    <div id={id} className={"hdx" + (shown ? " open" : "")} aria-hidden={!open}>
      <div className="hdx-in">{children}</div>
    </div>
  );
}
