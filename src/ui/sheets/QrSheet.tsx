import { useLibraryEngine, useLibraryState } from "../../app/AppProvider";
import type { ActiveSheet, QrSheetView } from "../../app/sheetState";
import { formatQrTag } from "../../domain/duitnow";
import { findSavedItemById, inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { SavedQr } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Action, Label, ListGroup } from "../primitives/kit";
import { Editor } from "./Editor";
import { Preview } from "./Preview";
import { BankPickerStrip, IneligibleCodeActions, QrSummary } from "./QrSummary";

export function QrSheet({
  qrId,
  view,
  openSheet,
  onBack,
  onClose,
  tell,
}: {
  readonly qrId: string;
  readonly view: QrSheetView;
  readonly openSheet: (next: ActiveSheet) => void;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const state = useLibraryState();
  const engine = useLibraryEngine();

  const item = findSavedItemById(state.items, qrId);
  if (!item || item.kind !== "qr") {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const payee = state.payees.find((candidate) => candidate.id === item.payeeId);
  const displayName = payee
    ? payeeDisplayName(payee)
    : formatQrTag(item.payload);
  const favorite =
    state.pendingFavoriteId === item.id ? !item.favorite : item.favorite;
  const savedQrs = state.items.filter(
    (entry): entry is SavedQr => entry.kind === "qr",
  );

  if (view === "delete") {
    return (
      <>
        <Label>{messages.sheets.entry.deletePrompt(displayName)}</Label>
        <Action
          variant="danger"
          label={messages.sheets.entry.deleteConfirm}
          on={() => {
            void engine.removeItem(item.id).then((removed) => {
              if (removed) {
                onClose();
              }
            });
          }}
        />
      </>
    );
  }

  const { code } = inspectQrPayload(item.payload);
  if (!code) {
    return (
      <>
        <Label>{messages.sheets.entry.qrUnavailable}</Label>
        <Action
          variant="destructive"
          icon="Trash2"
          label={messages.sheets.entry.deleteConfirm}
          on={() => openSheet({ kind: "qr", qrId: item.id, view: "delete" })}
        />
      </>
    );
  }

  if (view === "edit") {
    return (
      <Editor
        qr={item}
        payees={state.payees}
        savedQrs={savedQrs}
        onSave={(input) => {
          void engine.saveQr(input).then((saved) => {
            if (saved) {
              onBack();
            }
          });
        }}
        onPickContact={engine.pickContact}
        tell={tell}
      />
    );
  }

  if (view === "preview" && code.verdict === "eligible") {
    return (
      <Preview
        full
        name={displayName}
        raw={item.payload}
        renderQr={engine.renderQr}
        notice={tell}
      />
    );
  }

  const eligible = code.verdict === "eligible";

  return (
    <>
      <QrSummary
        itemId={item.id}
        code={code}
        duplicate={view === "duplicate"}
        eligible={eligible}
        renderQr={engine.renderQr}
        tell={tell}
      />
      {eligible ? (
        <>
          {payee?.lookupKey &&
            payee.cachedName &&
            payee.cachedName !== payee.manualName && (
              <Label muted>
                {messages.sheets.entry.linkedPrefix + payee.cachedName}
              </Label>
            )}
          <BankPickerStrip
            onSelectBank={(bankId) => {
              void engine.handoffToBank(
                { qrId: item.id, payload: item.payload },
                bankId,
              );
            }}
          />
          <ListGroup>
            <Action
              icon="Pencil"
              label={messages.sheets.entry.editDetails}
              on={() => openSheet({ kind: "qr", qrId: item.id, view: "edit" })}
            />
            <Action
              icon="Contact"
              label={messages.sheets.entry.managePayee}
              on={() => openSheet({ kind: "payee", payeeId: item.payeeId })}
            />
            <Action
              icon="Share2"
              label={messages.sheets.entry.shareQr}
              on={() =>
                openSheet({ kind: "qr", qrId: item.id, view: "preview" })
              }
            />
            <Action
              icon="Star"
              label={
                favorite
                  ? messages.sheets.entry.removeFavorite
                  : messages.sheets.entry.addFavorite
              }
              selected={favorite}
              on={() => {
                void engine.toggleFavorite(item.id);
              }}
            />
          </ListGroup>
          <Action
            variant="destructive"
            icon="Trash2"
            label={messages.sheets.entry.deleteConfirm}
            on={() =>
              openSheet({ kind: "qr", qrId: item.id, view: "delete" })
            }
          />
        </>
      ) : (
        <IneligibleCodeActions
          verdict={code.verdict}
          onTryAnother={() => openSheet({ kind: "add" })}
        />
      )}
    </>
  );
}
