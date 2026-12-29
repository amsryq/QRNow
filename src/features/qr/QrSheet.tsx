import { View } from "nitro-ui-renderer";
import { useState } from "react";
import { useApp, useExitWrite } from "../../app/AppProvider";
import type { QrSheetView } from "../../app/navigation/sheetState";
import { findSavedItemById } from "../library/queries";
import { inspectQrPayload } from "./metadata";
import { DeleteQrDialog } from "./DeleteQrDialog";
import { payeeDisplayName } from "../payees/model";
import { MoveQr } from "./MoveQr";
import { useMessages } from "../../i18n/Localization";
import { shape, space, spacing } from "../../ui/theme/tokens";
import { Avatar } from "../../ui/components/Avatar";
import { Glyph } from "../../ui/components/Glyph";
import { ListRow } from "../../ui/components/ListRow";
import { Label } from "../../ui/components/Label";
import { ListGroup } from "../../ui/components/ListGroup";
import { Tap } from "../../ui/components/Tap";
import { useColors } from "../../ui/theme/ThemeProvider";
import { QrEditor } from "./QrEditor";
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
  const exitWrite = useExitWrite();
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
      <QrEditor
        qr={item}
        onSave={(input) => {
          void exitWrite(() => engine.saveQr(input)).then((saved) => {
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
            feedback="row"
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
              gap: spacing.md,
              minHeight: 64,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
            }}
            style={{
              background: colors.card,
              cornerRadius: space.inner,
            }}
          >
            <Avatar
              name={name}
              background={colors.primaryContainer}
              color={colors.onPrimaryContainer}
            />
            <View layout={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
              <Label font="titleMediumEmphasized" color={colors.onSurface}>
                {name}
              </Label>
              <Label font="bodySmall" color={colors.onSurfaceVariant}>
                {messages.sheets.titles.payee}
              </Label>
            </View>
            <View
              layout={{
                width: 36,
                height: 36,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={{
                background: colors.primaryContainer,
                cornerRadius: shape.full,
              }}
            >
              <Glyph name="Pencil" size={16} color={colors.onPrimaryContainer} />
            </View>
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
          icon="ArrowRightLeft"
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
          icon="Info"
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
        testID="open-delete-qr"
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
