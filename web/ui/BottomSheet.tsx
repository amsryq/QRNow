import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { prefersReducedMotion } from "../motion";
import { Icon } from "./Core";

export function BottomSheet({
  title,
  subtitle,
  closeLabel,
  headerAction,
  headerExtra,
  compactScan = false,
  closing = false,
  covered = false,
  onClose,
  onDismiss,
  children,
  overlay,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly closeLabel: string;
  readonly headerAction?: ReactNode;
  readonly headerExtra?: ReactNode;
  readonly compactScan?: boolean;
  readonly closing?: boolean;
  readonly covered?: boolean;
  readonly onClose: () => void;
  readonly onDismiss: () => void;
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
}) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (!closing) {
      return;
    }
    if (reduced) {
      onDismiss();
      return;
    }
    const timer = window.setTimeout(onDismiss, 190);
    return () => window.clearTimeout(timer);
  }, [closing, onDismiss, reduced]);

  useEffect(() => {
    if (covered || closing) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [covered, closing, onClose]);

  useLayoutEffect(() => {
    if (!closing && sheetRef.current) {
      sheetRef.current.style.transform = "";
      sheetRef.current.style.transition = "";
    }
    if (!closing && backdropRef.current) {
      backdropRef.current.style.opacity = "";
      backdropRef.current.style.transition = "";
    }
  }, [closing]);

  // Native touch pull-to-dismiss (mirrors src/ui/components/BottomSheet.tsx).
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || covered || closing) {
      return;
    }
    let state: {
      startX: number;
      originY: number;
      lastY: number;
      lastTime: number;
      vy: number;
      offset: number;
      fromHeader: boolean;
      pulling: boolean;
      lockedHorizontal: boolean;
    } | null = null;

    const resetStyles = () => {
      sheet.style.transition = reduced ? "none" : "transform var(--fast)";
      sheet.style.transform = "";
      if (backdropRef.current) {
        backdropRef.current.style.transition = reduced
          ? "none"
          : "opacity 160ms ease";
        backdropRef.current.style.opacity = "";
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const hit = document.elementFromPoint(touch.clientX, touch.clientY);
      if (
        hit?.closest(
          "input, select, textarea, .sheet-close-btn, .sheet-fav-btn",
        )
      ) {
        return;
      }
      const fromHeader = Boolean(
        hit?.closest(".sheet-handle-wrap, .sheet-header"),
      );
      state = {
        startX: touch.clientX,
        originY: touch.clientY,
        lastY: touch.clientY,
        lastTime: e.timeStamp,
        vy: 0,
        offset: 0,
        fromHeader,
        pulling: false,
        lockedHorizontal: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!state || e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const scrollEl = scrollRef.current;
      if (
        !state.fromHeader &&
        !state.pulling &&
        (scrollEl?.scrollTop ?? 0) > 0
      ) {
        state.originY = touch.clientY;
        state.lastY = touch.clientY;
        state.lastTime = e.timeStamp;
        return;
      }
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.originY;
      if (!state.pulling) {
        if (state.lockedHorizontal) {
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          state.lockedHorizontal = true;
          return;
        }
        if (dy <= (state.fromHeader ? 2 : 6)) {
          return;
        }
        state.pulling = true;
      }
      e.preventDefault();
      const dt = Math.max(8, e.timeStamp - state.lastTime);
      state.vy = ((touch.clientY - state.lastY) * 1000) / dt;
      state.lastY = touch.clientY;
      state.lastTime = e.timeStamp;
      const ty = Math.max(0, dy);
      state.offset = ty;
      const height = Math.max(200, sheet.getBoundingClientRect().height);
      sheet.style.transition = "none";
      sheet.style.transform = `translate3d(0, ${ty}px, 0)`;
      if (backdropRef.current) {
        backdropRef.current.style.transition = "none";
        backdropRef.current.style.opacity = String(
          Math.max(0, 1 - ty / height),
        );
      }
    };

    const onTouchEnd = () => {
      if (!state) {
        return;
      }
      const { pulling, offset, vy } = state;
      state = null;
      if (!pulling) {
        return;
      }
      const height = Math.max(200, sheet.getBoundingClientRect().height);
      const shouldDismiss =
        offset > Math.min(100, height * 0.2) || (vy > 450 && offset > 12);
      if (shouldDismiss) {
        sheet.style.transition = reduced ? "none" : "transform 180ms ease-in";
        sheet.style.transform = "translate3d(0, 100%, 0)";
        if (backdropRef.current) {
          backdropRef.current.style.transition = reduced
            ? "none"
            : "opacity 180ms ease";
          backdropRef.current.style.opacity = "0";
        }
        onCloseRef.current();
      } else {
        resetStyles();
      }
    };

    sheet.addEventListener("touchstart", onTouchStart, { passive: true });
    sheet.addEventListener("touchmove", onTouchMove, { passive: false });
    sheet.addEventListener("touchend", onTouchEnd, { passive: true });
    sheet.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      sheet.removeEventListener("touchstart", onTouchStart);
      sheet.removeEventListener("touchmove", onTouchMove);
      sheet.removeEventListener("touchend", onTouchEnd);
      sheet.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [covered, closing, reduced]);

  return createPortal(
    <div
      ref={backdropRef}
      className={`sheet-backdrop ${closing ? "sheet-closing" : ""}`}
      aria-hidden={covered || undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget && !closing) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sheet-panel ${compactScan ? "sheet-compact" : "sheet-standard"} ${closing ? "sheet-closing" : ""}`}
      >
        <div className="sheet-handle-wrap">
          <span className="sheet-handle" />
        </div>
        <div className="sheet-header">
          <div className="sheet-header-copy">
            <h2 className="sheet-title">{title}</h2>
            {subtitle && <p className="sheet-subtitle">{subtitle}</p>}
          </div>
          {headerAction}
          <button
            type="button"
            className="icon-btn icon-btn-md sheet-close-btn muted-icon"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <Icon name="X" size={20} />
          </button>
        </div>
        {headerExtra}
        <div ref={scrollRef} className="sheet-body">
          {children}
        </div>
      </div>
      {overlay}
    </div>,
    document.body,
  );
}
