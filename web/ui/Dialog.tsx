import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { AppMessages } from "../../src/i18n/messages";
import { prefersReducedMotion } from "../motion";
import { Button, Icon } from "./Core";
import type { IconName } from "./Core";

export function Dialog({
  title,
  children,
  onDismiss,
  dismissible = true,
  icon = "Info",
  tone = "info",
  confirm,
  dismissLabel,
  m,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly onDismiss: () => void;
  readonly dismissible?: boolean;
  readonly icon?: IconName;
  readonly tone?: "info" | "warning" | "danger";
  readonly confirm?: { readonly label: string; readonly onPress: () => void };
  readonly dismissLabel?: string;
  readonly m: AppMessages;
}) {
  const [exiting, setExiting] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const reduced = prefersReducedMotion();

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const leave = useCallback(
    (action: () => void) => {
      if (exiting) {
        return;
      }
      if (reduced) {
        action();
        return;
      }
      setExiting(true);
      timerRef.current = window.setTimeout(action, 150);
    },
    [exiting, reduced],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) {
        e.stopPropagation();
        leave(onDismiss);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dismissible, leave, onDismiss]);

  return createPortal(
    <div
      className={`dialog-scrim ${exiting ? "exiting" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) {
          leave(onDismiss);
        }
      }}
    >
      <div className="dialog-card">
        <div className="dialog-scroll">
          <div className="dialog-header">
            <span className={`dialog-icon dialog-icon-${tone}`}>
              <Icon name={icon} size={24} />
            </span>
            <h2 className="dialog-title">{title}</h2>
          </div>
          <div className="dialog-body">{children}</div>
        </div>
        <div className="dialog-actions">
          {confirm ? (
            <>
              <Button
                variant="ghost"
                label={dismissLabel ?? m.app.cancel}
                onClick={() => leave(onDismiss)}
              />
              <Button
                variant={tone === "danger" ? "danger" : "primary"}
                label={confirm.label}
                onClick={() => leave(confirm.onPress)}
              />
            </>
          ) : (
            <Button
              variant="primary"
              label={dismissLabel ?? m.app.gotIt}
              onClick={() => leave(onDismiss)}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AlertDialog({
  title,
  children,
  confirmLabel,
  icon = "Trash2",
  cancelLabel,
  destructive = false,
  onConfirm,
  onCancel,
  m,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly destructive?: boolean;
  readonly icon?: IconName;
  readonly cancelLabel?: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly m: AppMessages;
}) {
  return (
    <Dialog
      title={title}
      onDismiss={onCancel}
      dismissible={false}
      icon={icon}
      tone={destructive ? "danger" : "info"}
      confirm={{ label: confirmLabel, onPress: onConfirm }}
      dismissLabel={cancelLabel ?? m.app.cancel}
      m={m}
    >
      {children}
    </Dialog>
  );
}
