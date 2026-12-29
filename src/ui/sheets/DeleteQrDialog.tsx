import { useEffect } from "react";
import { useApp, useExitWrite } from "../../app/AppProvider";
import { findSavedItemById } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { AlertDialog } from "../primitives/AlertDialog";
import { Label, useColors } from "../primitives/kit";

export function DeleteQrDialog({
  qrId,
  onDismiss,
  onRemoved,
}: {
  readonly qrId: string;
  readonly onDismiss: () => void;
  readonly onRemoved?: () => void;
}) {
  const exitWrite = useExitWrite();
  const { state, engine } = useApp();
  const c = useColors();
  const { entry, titles, recent } = useMessages().sheets;
  const item = findSavedItemById(state.items, qrId);

  useEffect(() => {
    if (item?.kind !== "qr") {
      onDismiss();
    }
  }, [item, onDismiss]);

  if (item?.kind !== "qr") {
    return null;
  }
  const payee = state.payees.find((candidate) => candidate.id === item.payeeId);
  const name = payee ? payeeDisplayName(payee) : recent.unknown;
  return (
    <AlertDialog
      destructive
      icon="Trash2"
      title={titles.delete}
      confirmLabel={entry.deleteConfirm}
      onCancel={onDismiss}
      onConfirm={() => {
        onDismiss();
        void exitWrite(() => engine.removeItem(qrId)).then((removed) => {
          if (removed) {
            onRemoved?.();
          }
        });
      }}
    >
      <Label font="bodyMedium" color={c.onSurfaceVariant}>
        {entry.deletePrompt(name)}
      </Label>
    </AlertDialog>
  );
}
