import type { ReactNode } from "react";
import { useMessages } from "../../i18n/Localization";
import type { IconName } from "./Glyph";
import { Dialog } from "./Dialog";

export function AlertDialog({
  title,
  children,
  confirmLabel,
  icon,
  cancelLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly destructive?: boolean;
  readonly icon?: IconName;
  readonly cancelLabel?: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const { cancel } = useMessages().app;
  return (
    <Dialog
      title={title}
      onDismiss={onCancel}
      dismissible={false}
      icon={icon}
      tone={destructive ? "danger" : "info"}
      confirm={{ label: confirmLabel, onPress: onConfirm }}
      dismissLabel={cancelLabel ?? cancel}
    >
      {children}
    </Dialog>
  );
}
