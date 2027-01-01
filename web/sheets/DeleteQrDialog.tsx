import { findSavedItemById } from "../../src/features/library/queries";
import { payeeDisplayName } from "../../src/features/payees/model";
import type { LibraryState } from "../../src/app/libraryEngine";
import type { AppMessages } from "../../src/i18n/messages";
import { engine } from "../platform";
import { AlertDialog } from "../ui/primitives";

export function DeleteQrDialog({
  qrId,
  state,
  m,
  onDismiss,
  onRemoved,
}: {
  readonly qrId: string;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly onDismiss: () => void;
  readonly onRemoved?: () => void;
}) {
  const item = findSavedItemById(state.items, qrId);
  if (item?.kind !== "qr") {
    return null;
  }
  const payee = state.payees.find((p) => p.id === item.payeeId);
  const name = payee ? payeeDisplayName(payee) : m.sheets.recent.unknown;
  return (
    <AlertDialog
      destructive
      icon="Trash2"
      title={m.sheets.titles.delete}
      confirmLabel={m.sheets.entry.deleteConfirm}
      onCancel={onDismiss}
      onConfirm={() => {
        onDismiss();
        void engine.removeItem(qrId).then((removed) => {
          if (removed) {
            onRemoved?.();
          }
        });
      }}
      m={m}
    >
      <p className="dialog-text muted">{m.sheets.entry.deletePrompt(name)}</p>
    </AlertDialog>
  );
}
