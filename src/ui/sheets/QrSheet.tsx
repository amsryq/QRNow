import { View } from "nitro-ui-renderer";
import { useState } from "react";
import { useApp } from "../../app/AppProvider";
import type { QrSheetView } from "../../app/sheetState";
import { findSavedItemById, inspectQrPayload } from "../../domain/library";
import { DeleteQrDialog } from "./DeleteQrDialog";
import { payeeDisplayName } from "../../domain/model";
import { entryInitials } from "../presenters/libraryView";
import { MoveQr } from "./MoveQr";
import { useMessages } from "../../theme/Localization";
import {
  Avatar,
  Glyph,
  ListRow,
  Label,
  ListGroup,
  Tap,
  useColors,
} from "../primitives/kit";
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
  const { state, engine, sheets } = useApp();
  const colors = useColors();

  const item = findSavedItemById(state.items, qrId);
  if (!item || item.kind !== "qr") {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const payee = state.payees.find((candidate) => candidate.id === item.payeeId);
  const name = payee && payeeDisplayName(payee);
  const multiple = state.items.some(
    (other) =>
      other.kind === "qr" &&
      other.payeeId === item.payeeId &&
      other.id !== item.id,
  );

  const { code } = inspectQrPayload(item.payload);
  if (!code) {
    return (
      <>
        <Label>{messages.sheets.entry.qrUnavailable}</Label>
        <DeleteQrRow qrId={item.id} />
      </>
    );
  }

  if (view === "info") {
    return (
      <QrInfoDetails
        code={code}
        duplicate={fromDuplicate}
        linkedName={payee?.lookupKey ? payee.cachedName : null}
      />
    );
  }

  if (view === "move") {
    return <MoveQr qr={item} />;
  }

  if (view === "edit") {
    return (
      <Editor
        qr={item}
        onSave={(input) => {
          void engine.saveQr(input).then((saved) => {
            if (saved) {
              sheets.back();
            }
          });
        }}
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
          <DeleteQrRow qrId={item.id} />
        </ListGroup>
      }
      handoffTarget={{ qrId: item.id, payload: item.payload }}
    >
      {name && (
        <ListGroup>
          <Tap
            label={messages.sheets.payee.edit + ", " + name}
            testID="edit-payee"
            on={() =>
              sheets.openSheet({
                kind: "payee",
                payeeId: item.payeeId,
                editing: true,
              })
            }
            layout={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
            }}
            style={{ background: colors.surface }}
          >
            <Avatar label={entryInitials(name)} />
            <View layout={{ flex: 1, minWidth: 0 }}>
              <Label font="name">{name}</Label>
              <Label font="meta" muted>
                {messages.sheets.titles.payee}
              </Label>
            </View>
            <Glyph name="Pencil" size={18} color={colors.blue} />
          </Tap>
          {multiple && (
            <ListRow
              label={messages.sheets.payee.another}
              chevron
              on={() =>
                sheets.openSheet({ kind: "payee", payeeId: item.payeeId })
              }
            />
          )}
        </ListGroup>
      )}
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
          icon="ArrowDownUp"
          chevron
          label={messages.sheets.payee.move}
          on={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "move" })
          }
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
      </ListGroup>
    </QrCodeShell>
  );
}

function DeleteQrRow({ qrId }: { readonly qrId: string }) {
  const [open, setOpen] = useState(false);
  const { sheets } = useApp();
  const { entry } = useMessages().sheets;
  return (
    <>
      <ListRow
        variant="destructive"
        icon="Trash2"
        label={entry.deleteConfirm}
        on={() => setOpen(true)}
      />
      {open && (
        <DeleteQrDialog
          qrId={qrId}
          onDismiss={() => setOpen(false)}
          onRemoved={sheets.close}
        />
      )}
    </>
  );
}
