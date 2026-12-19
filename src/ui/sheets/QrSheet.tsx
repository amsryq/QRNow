import { useApp } from "../../app/AppProvider";
import type { QrSheetView } from "../../app/sheetState";
import { findSavedItemById, inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { SavedQr } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Button, ListRow, Label, ListGroup } from "../primitives/kit";
import { Editor } from "./Editor";
import { QrCodeShell, QrInfoDetails } from "./QrSummary";

export function QrSheet({
  qrId,
  view,
  fromDuplicate,
}: {
  readonly qrId: string;
  readonly view: QrSheetView;
  readonly fromDuplicate?: boolean;
}) {
  const messages = useMessages();
  const { state, engine, sheets, tell } = useApp();

  const item = findSavedItemById(state.items, qrId);
  if (!item || item.kind !== "qr") {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const payee = state.payees.find((candidate) => candidate.id === item.payeeId);
  const displayName = payee
    ? payeeDisplayName(payee)
    : messages.sheets.recent.unknown;
  const favorite =
    state.pendingFavoriteId === item.id ? !item.favorite : item.favorite;
  const savedQrs = state.items.filter(
    (entry): entry is SavedQr => entry.kind === "qr",
  );

  if (view === "delete") {
    return (
      <>
        <Label>{messages.sheets.entry.deletePrompt(displayName)}</Label>
        <Button
          variant="danger"
          label={messages.sheets.entry.deleteConfirm}
          on={() => {
            void engine.removeItem(item.id).then((removed) => {
              if (removed) {
                sheets.close();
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
        <ListRow
          variant="destructive"
          icon="Trash2"
          label={messages.sheets.entry.deleteConfirm}
          on={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "delete" })
          }
        />
      </>
    );
  }

  if (view === "info") {
    return (
      <QrInfoDetails
        code={code}
        duplicate={fromDuplicate}
        linkedName={
          payee?.lookupKey && payee.cachedName !== payee.manualName
            ? payee.cachedName
            : null
        }
      />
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
              sheets.back();
            }
          });
        }}
        onPickContact={engine.pickContact}
        tell={tell}
      />
    );
  }

  return (
    <QrCodeShell
      itemId={item.id}
      code={code}
      preview={view === "preview"}
      qrNameOverride={item.qrNameOverride}
      providerOverride={item.providerOverride}
      onOpenPreview={() =>
        sheets.openSheet({ kind: "qr", qrId: item.id, view: "preview" })
      }
      onHowItWorks={() => sheets.openSheet({ kind: "howItWorks" })}
      footer={
        <ListGroup>
          <ListRow
            variant="destructive"
            icon="Trash2"
            label={messages.sheets.entry.deleteConfirm}
            on={() =>
              sheets.openSheet({ kind: "qr", qrId: item.id, view: "delete" })
            }
          />
        </ListGroup>
      }
      handoffTarget={{ qrId: item.id, payload: item.payload }}
    >
      <Label
        muted
        font="meta"
        style={{ fontWeight: "700", marginTop: 4, marginLeft: 4 }}
      >
        {messages.sheets.entry.manageHeading}
      </Label>
      <ListGroup>
        <ListRow
          icon="Pencil"
          chevron
          label={messages.sheets.entry.editDetails}
          on={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "edit" })
          }
        />
        <ListRow
          icon="Contact"
          chevron
          label={messages.sheets.entry.managePayee}
          on={() => sheets.openSheet({ kind: "payee", payeeId: item.payeeId })}
        />
        <ListRow
          icon="Share2"
          chevron
          label={messages.sheets.entry.shareQr}
          on={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "preview" })
          }
        />
        <ListRow
          icon="SlidersHorizontal"
          chevron
          label={messages.sheets.entry.qrInfo}
          on={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "info" })
          }
        />
        <ListRow
          icon="Star"
          label={messages.sheets.entry.favorite}
          checked={favorite}
          on={() => {
            void engine.toggleFavorite(item.id);
          }}
        />
      </ListGroup>
    </QrCodeShell>
  );
}
