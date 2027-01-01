import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { prefersReducedMotion } from "../motion";
import type { IconName } from "./Core";
import { ListGroup, ListRow } from "./List";
import type { ListRowVariant, MenuAnchor } from "./List";

export type { MenuAnchor };

export type AnchoredMenuItem = {
  readonly key?: string;
  readonly label: string;
  readonly icon?: IconName;
  readonly selected?: boolean;
  readonly variant?: ListRowVariant;
  readonly testID?: string;
  readonly on: () => void;
};

export function AnchoredMenu({
  anchor,
  items,
  title,
  subtitle,
  align = "end",
  scrim = false,
  onClosing,
  onClose,
}: {
  readonly anchor: MenuAnchor;
  readonly items: ReadonlyArray<AnchoredMenuItem>;
  readonly title?: string;
  readonly subtitle?: string;
  readonly align?: "start" | "center" | "end";
  readonly scrim?: boolean;
  readonly onClosing?: () => void;
  readonly onClose: () => void;
}) {
  const [exiting, setExiting] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const reduced = prefersReducedMotion();

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const dismiss = useCallback(
    (action?: () => void) => {
      if (exiting) {
        return;
      }
      onClosing?.();
      if (reduced) {
        onClose();
        action?.();
        return;
      }
      setExiting(true);
      timerRef.current = window.setTimeout(() => {
        onClose();
        action?.();
      }, 150);
    },
    [exiting, onClose, onClosing, reduced],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dismiss]);

  const margin = 12;
  const maxAvailableWidth = Math.max(180, window.innerWidth - margin * 2);
  const width = Math.min(268, maxAvailableWidth);
  const minLeft = margin;
  const maxLeft = Math.max(minLeft, window.innerWidth - width - margin);
  const desiredLeft =
    anchor.touchX !== undefined
      ? anchor.touchX - width / 2
      : align === "start"
        ? anchor.x
        : align === "center"
          ? anchor.x + anchor.width / 2 - width / 2
          : anchor.x + anchor.width - width;
  const left = Math.max(minLeft, Math.min(desiredLeft, maxLeft));

  const estHeight = Math.min(
    window.innerHeight - margin * 2,
    (title || subtitle ? 52 : 0) + items.length * 54 + 12,
  );
  const below = anchor.y + anchor.height + 6;
  const fitsBelow = below + estHeight <= window.innerHeight - margin;
  const above = !fitsBelow && anchor.y > window.innerHeight / 2;
  const style = above
    ? {
        left,
        width,
        bottom: Math.max(
          margin,
          Math.min(
            window.innerHeight - anchor.y + 6,
            window.innerHeight - estHeight - margin,
          ),
        ),
        maxHeight: window.innerHeight - margin * 2,
      }
    : {
        left,
        width,
        top: Math.max(
          margin,
          Math.min(below, window.innerHeight - estHeight - margin),
        ),
        maxHeight: window.innerHeight - margin * 2,
      };

  return createPortal(
    <div
      className={`anchored-overlay ${scrim ? "anchored-scrim" : ""} ${exiting ? "exiting" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dismiss();
        }
      }}
    >
      <div
        className={`anchored-card ${above ? "anchored-above" : ""}`}
        role="menu"
        style={style}
      >
        {(title || subtitle) && (
          <div className="anchored-header">
            {title && (
              <div
                className={
                  subtitle ? "anchored-title-strong" : "anchored-title"
                }
              >
                {title}
              </div>
            )}
            {subtitle && <div className="anchored-subtitle">{subtitle}</div>}
          </div>
        )}
        <div className="anchored-scroll">
          <ListGroup>
            {items.map((item, idx) => (
              <ListRow
                key={item.key ?? `${idx}:${item.label}`}
                label={item.label}
                icon={item.icon}
                variant={item.variant}
                selected={item.selected}
                testID={item.testID}
                onClick={() => dismiss(item.on)}
              />
            ))}
          </ListGroup>
        </div>
      </div>
    </div>,
    document.body,
  );
}
