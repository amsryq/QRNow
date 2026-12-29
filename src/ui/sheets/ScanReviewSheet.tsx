import { View } from "nitro-ui-renderer";
import { Preview, QrCardFrame } from "./Preview";
import { useApp, useExitWrite } from "../../app/AppProvider";
import { findSavedQrByPayload, inspectQrPayload, suggestedPayeeCategory } from "../../domain/library";
import { useMessages } from "../../theme/Localization";
import {
  Glyph,
  Tap,
  useColors,
  ListRow,
  Label,
  ListGroup,
} from "../primitives/kit";
import { PaymentPanel, QrCodeShell, QrInfoDetails } from "./QrSummary";
import { PayeeEditor } from "./PayeeSheet";

export function ScanReviewSheet({
  scanId,
  fromInbox,
  view = "review",
}: {
  readonly fromInbox?: boolean;
  readonly scanId: number;
  readonly view?: "review" | "preview" | "info" | "save";
}) {
  const messages = useMessages();
  const exitWrite = useExitWrite();
  const { state, engine, sheets, tell } = useApp();
  const c = useColors();
  const copy = messages.sheets.payee;

  const event = state.history.find((item) => item.id === scanId);
  if (!event) {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const { code, providerInfo } = inspectQrPayload(event.payload);
  if (!code) {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  if (view === "info") {
    return <QrInfoDetails code={code} />;
  }
  if (view === "save") {
    return (
      <PayeeEditor
        key={event.id}
        scanId={event.id}
        manualName={code.qrName.trim()}
        category={suggestedPayeeCategory(code.category)}
      />
    );
  }

  const savedMatch = findSavedQrByPayload(state.items, event.payload);
  const addEntry = sheets.stack.find((e) => e.sheet.kind === "add");
  const owner =
    addEntry?.sheet.kind === "add" ? addEntry.sheet.payeeId : undefined;
  const onDismiss =
    event.status === "UNHANDLED"
      ? () => {
          void exitWrite(() => engine.dismissScan(event.id)).then((dismissed) => {
            if (dismissed) {
              if (owner && addEntry) {
                sheets.dismiss(addEntry.id);
              } else if (fromInbox) {
                sheets.back();
              } else {
                sheets.close();
              }
            }
          });
        }
      : undefined;

  if (!savedMatch && code.verdict === "eligible" && view === "review") {
    return (
      <View>
        <View layout={{ alignItems: "center", paddingTop: 6, paddingBottom: 4 }}>
          <QrCardFrame layout={{ width: 224 }} glow="compact">
            <Preview
              deck
              raw={event.payload}
              name={code.qrName}
              provider={providerInfo}
              renderQr={engine.renderQr}
              notice={tell}
              onExpand={() =>
                sheets.openSheet({ kind: "scan", scanId, view: "preview" })
              }
            />
          </QrCardFrame>
        </View>
        <PaymentPanel
          code={code}
          handoffTarget={{ payload: event.payload }}
          onHowItWorks={() => sheets.openSheet({ kind: "howItWorks" })}
        />
        <View layout={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
          <Tap
            label={copy.dismiss}
            on={onDismiss ?? sheets.back}
            feedback="pill"
            layout={{
              flex: 1,
              minHeight: 52,
              borderWidth: 1,
              alignItems: "center",
              justifyContent: "center",
            }}
            style={{ cornerRadius: 26, borderColor: c.outline }}
          >
            <Label weight="semibold" size={15} color={c.primary}>
              {copy.dismiss}
            </Label>
          </Tap>
          <Tap
            label={copy.save}
            on={() => {
              if (!owner) {
                sheets.openSheet({ kind: "scan", scanId: event.id, view: "save" });
                return;
              }
              void exitWrite(() => engine.saveScan(event.id, owner)).then((saved) => {
                if (saved) {
                  sheets.savedScan(event.id, saved.qr.id);
                }
              });
            }}
            feedback="pill"
            layout={{
              flex: 1.4,
              minHeight: 52,
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
            }}
            style={{ cornerRadius: 26, background: c.primary }}
          >
            <Glyph name="Check" color={c.onPrimary} size={20} />
            <Label weight="semibold" size={15} color={c.onPrimary}>
              {copy.save}
            </Label>
          </Tap>
        </View>
      </View>
    );
  }
  return (
    <QrCodeShell
      itemId={`scan-${event.id}`}
      code={code}
      preview={view === "preview"}
      qrNameOverride={savedMatch?.qrNameOverride}
      providerOverride={savedMatch?.providerOverride}
      onOpenPreview={() =>
        sheets.openSheet({
          kind: "scan",
          scanId: event.id,
          view: "preview",
        })
      }
      onHowItWorks={() => sheets.openSheet({ kind: "howItWorks" })}
      footer={
        onDismiss && (
          <ListGroup>
            <ListRow
              variant="destructive"
              icon="Trash2"
              label={messages.sheets.entry.dismissScan}
              on={onDismiss}
            />
          </ListGroup>
        )
      }
      handoffTarget={{ qrId: savedMatch?.id, payload: event.payload }}
      onDismiss={onDismiss}
    >
      <ListGroup>
        <ListRow
          icon="Share2"
          chevron
          label={messages.sheets.entry.shareQr}
          on={() =>
            sheets.openSheet({
              kind: "scan",
              scanId: event.id,
              view: "preview",
            })
          }
        />
        <ListRow
          icon="Info"
          chevron
          label={messages.sheets.entry.qrInfo}
          on={() =>
            sheets.openSheet({
              kind: "scan",
              scanId: event.id,
              view: "info",
            })
          }
        />
      </ListGroup>
    </QrCodeShell>
  );
}
