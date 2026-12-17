import { useLibraryEngine, useLibraryState } from "../../app/AppProvider";
import type { ActiveSheet } from "../../app/sheetState";
import { findSavedQrByPayload, inspectQrPayload } from "../../domain/library";
import { useMessages } from "../../theme/Localization";
import { Action, Label, ListGroup } from "../primitives/kit";
import { Preview } from "./Preview";
import { BankPickerStrip, IneligibleCodeActions, QrSummary } from "./QrSummary";

export function ScanReviewSheet({
  scanId,
  view = "review",
  openSheet,
  onReviewQr,
  onClose,
  tell,
}: {
  readonly scanId: number;
  readonly view?: "review" | "preview";
  readonly openSheet: (next: ActiveSheet) => void;
  readonly onReviewQr: (qrId: string) => void;
  readonly onClose: () => void;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const state = useLibraryState();
  const engine = useLibraryEngine();

  const event = state.history.find((item) => item.id === scanId);
  if (!event) {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const { code } = inspectQrPayload(event.payload);
  if (!code) {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  const eligible = code.verdict === "eligible";
  if (view === "preview" && eligible) {
    return (
      <Preview
        full
        name={code.qrName.trim() || messages.sheets.recent.unknown}
        raw={event.payload}
        renderQr={engine.renderQr}
        notice={tell}
      />
    );
  }

  const savedMatch = findSavedQrByPayload(state.items, event.payload);
  const pending = event.status === "UNHANDLED";

  return (
    <>
      <QrSummary
        itemId={`scan-${event.id}`}
        code={code}
        duplicate={false}
        eligible={eligible}
        renderQr={engine.renderQr}
        tell={tell}
      />
      {eligible ? (
        <>
          <BankPickerStrip
            onSelectBank={(bankId) => {
              void engine.handoffToBank(
                { qrId: savedMatch?.id, payload: event.payload },
                bankId,
              );
            }}
          />
          <ListGroup>
            {!savedMatch && (
              <Action
                icon="Bookmark"
                label={messages.sheets.entry.saveToLibrary}
                on={() => {
                  void engine.saveScan(event.id).then((saved) => {
                    if (saved) {
                      onReviewQr(saved.qr.id);
                    }
                  });
                }}
              />
            )}
            <Action
              icon="Share2"
              label={messages.sheets.entry.shareQr}
              on={() =>
                openSheet({ kind: "scan", scanId: event.id, view: "preview" })
              }
            />
          </ListGroup>
          {pending && (
            <Action
              variant="destructive"
              icon="Trash2"
              label={messages.sheets.entry.dismissScan}
              on={() => {
                void engine.dismissScan(event.id).then((dismissed) => {
                  if (dismissed) {
                    onClose();
                  }
                });
              }}
            />
          )}
        </>
      ) : (
        <IneligibleCodeActions
          verdict={code.verdict}
          onTryAnother={() => openSheet({ kind: "add" })}
          onDismiss={
            pending
              ? () => {
                  void engine.dismissScan(event.id).then((dismissed) => {
                    if (dismissed) {
                      onClose();
                    }
                  });
                }
              : undefined
          }
        />
      )}
    </>
  );
}
