import { useApp } from "../../app/AppProvider";
import { findSavedQrByPayload, inspectQrPayload, suggestedPayeeCategory } from "../../domain/library";
import { useMessages } from "../../theme/Localization";
import { ListRow, Label, ListGroup } from "../primitives/kit";
import { QrCodeShell, QrInfoDetails } from "./QrSummary";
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
  const { state, engine, sheets } = useApp();

  const event = state.history.find((item) => item.id === scanId);
  if (!event) {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const { code } = inspectQrPayload(event.payload);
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
  const onDismiss =
    event.status === "UNHANDLED"
      ? () => {
          void engine.dismissScan(event.id).then((dismissed) => {
            if (dismissed) {
              if (fromInbox) {
                sheets.back();
              } else {
                sheets.close();
              }
            }
          });
        }
      : undefined;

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
        {!savedMatch && (
          <ListRow
            variant="accent"
            icon="Bookmark"
            chevron
            label={messages.sheets.entry.saveToLibrary}
            on={() => sheets.openSheet({ kind: "scan", scanId: event.id, view: "save" })}
          />
        )}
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
