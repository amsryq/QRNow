import { useState } from "react";
import { View } from "react-native";
import { useLibraryState, useScanHistory } from "../../app/AppProvider";
import type { ActiveSheet } from "../../app/sheetState";
import { eligibility, formatQrTag } from "../../domain/duitnow";
import { findSavedQrByPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, ScanEvent } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Action, Glyph, Label, ListGroup, Tap, useColors } from "../primitives/kit";

const PAGE_SIZE = 100;

function HistoryRow({
  stashed = false,
  event,
  payees,
  onOpen,
  onSave,
  onDismiss,
}: {
  readonly stashed?: boolean;
  readonly event: ScanEvent;
  readonly payees: ReadonlyArray<Payee>;
  readonly onOpen: () => void;
  readonly onSave: () => void;
  readonly onDismiss: () => void;
}) {
  const messages = useMessages();
  const colors = useColors();
  const code = eligibility(event.payload);
  const payee = event.payeeId
    ? payees.find((item) => item.id === event.payeeId)
    : undefined;
  const name =
    ("qrName" in code && code.qrName.trim()) || messages.sheets.recent.unknown;
  const contact = payee ? payeeDisplayName(payee) : undefined;
  const status = messages.sheets.recent.status[event.status];

  return (
    <View
      style={{
        flexDirection: stashed ? "row" : "column",
        alignItems: stashed ? "center" : undefined,
        paddingHorizontal: stashed ? 12 : 16,
        backgroundColor:
          !stashed && event.status === "UNHANDLED"
            ? colors.selected
            : colors.surface,
      }}
    >
      <Tap
        on={onOpen}
        style={{ gap: 4, paddingVertical: 14, flex: stashed ? 1 : undefined }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Label grow font="item">
            {name}
          </Label>
          {!stashed && (
            <Label
              font="meta"
              color={
                event.status === "UNHANDLED" ? colors.blue : colors.secondary
              }
            >
              {status}
            </Label>
          )}
        </View>
        <Label muted font="meta">
          {[
            contact !== name && contact,
            code.verdict === "eligible" && formatQrTag(event.payload),
            messages.format.timestamp(event.timestamp),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Label>
      </Tap>
      {stashed && event.status === "UNHANDLED" ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingLeft: 8,
          }}
        >
          {code.verdict === "eligible" && (
            <Tap
              accessibilityLabel={messages.sheets.recent.save}
              on={onSave}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.fill,
              }}
            >
              <Glyph name="Bookmark" color={colors.onFill} size={19} />
            </Tap>
          )}
          <Tap
            accessibilityLabel={messages.sheets.recent.dismiss}
            on={onDismiss}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.selected,
            }}
          >
            <Glyph name="X" color={colors.secondary} size={19} />
          </Tap>
        </View>
      ) : (
        event.status === "UNHANDLED" && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flexWrap: "wrap",
              justifyContent: "flex-start",
              gap: 16,
              paddingBottom: 14,
            }}
          >
            {code.verdict === "eligible" && (
              <Tap
                style={{
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  backgroundColor: colors.fill,
                }}
                on={onSave}
              >
                <Label color={colors.onFill}>
                  {messages.sheets.recent.save}
                </Label>
              </Tap>
            )}
            <Tap style={{ paddingVertical: 12 }} on={onDismiss}>
              <Label muted>{messages.sheets.recent.dismiss}</Label>
            </Tap>
          </View>
        )
      )}
    </View>
  );
}

function useScanPages(
  historyLength: number,
  loadHistoryPage: (limit: number, offset: number) => Promise<Array<ScanEvent>>,
) {
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(historyLength >= PAGE_SIZE);

  async function loadMore() {
    if (loading) {
      return;
    }
    setLoading(true);
    try {
      const page = await loadHistoryPage(PAGE_SIZE, historyLength);
      setHasMore(page.length === PAGE_SIZE);
    } catch {
      // The sheet remains usable if loading an older page fails.
    } finally {
      setLoading(false);
    }
  }

  return { loading, hasMore, loadMore };
}

export function Stashes({
  openSheet,
  onReviewQr,
  close,
}: {
  readonly openSheet: (next: ActiveSheet) => void;
  readonly onReviewQr: (qrId: string) => void;
  readonly close: () => void;
}) {
  const messages = useMessages();
  const copy = messages.sheets.stashes;
  const { items } = useLibraryState();
  const {
    history,
    payees,
    unhandledScanCount,
    loadHistoryPage,
    saveScan,
    dismissScan,
  } = useScanHistory();

  const pending = [
    ...new Map(
      history
        .filter((event) => event.status === "UNHANDLED")
        .map((event) => [event.payload, event]),
    ).values(),
  ];
  const { loading, loadMore } = useScanPages(history.length, loadHistoryPage);

  return (
    <>
      <Label muted>{pending.length ? copy.subtitle : copy.done}</Label>
      {pending.length > 0 && (
        <ListGroup>
          {pending.map((event) => (
            <HistoryRow
              key={event.id}
              event={event}
              payees={payees}
              stashed
              onOpen={() => {
                if (event.status === "SAVED") {
                  const saved = findSavedQrByPayload(items, event.payload);
                  if (saved) {
                    openSheet({ kind: "qr", qrId: saved.id, view: "details" });
                    return;
                  }
                }
                openSheet({ kind: "scan", scanId: event.id });
              }}
              onSave={() => {
                void saveScan(event.id).then((saved) => {
                  if (saved) {
                    onReviewQr(saved.qr.id);
                  }
                });
              }}
              onDismiss={() => {
                void dismissScan(event.id);
              }}
            />
          ))}
        </ListGroup>
      )}
      {pending.length < unhandledScanCount && (
        <Action
          label={
            loading ? messages.app.working : messages.sheets.recent.loadMore
          }
          on={() => void loadMore()}
        />
      )}
      <Action label={pending.length ? copy.later : copy.close} on={close} />
    </>
  );
}

export function RecentScans({
  openSheet,
  onReviewQr,
}: {
  readonly openSheet: (next: ActiveSheet) => void;
  readonly onReviewQr: (qrId: string) => void;
}) {
  const messages = useMessages();
  const { items } = useLibraryState();
  const { history, payees, loadHistoryPage, saveScan, dismissScan } =
    useScanHistory();
  const { loading, hasMore, loadMore } = useScanPages(
    history.length,
    loadHistoryPage,
  );

  return (
    <>
      {history.length ? (
        <ListGroup>
          {history.map((event) => (
            <HistoryRow
              key={event.id}
              event={event}
              payees={payees}
              onOpen={() => {
                if (event.status === "SAVED") {
                  const saved = findSavedQrByPayload(items, event.payload);
                  if (saved) {
                    openSheet({ kind: "qr", qrId: saved.id, view: "details" });
                    return;
                  }
                }
                openSheet({ kind: "scan", scanId: event.id });
              }}
              onSave={() => {
                void saveScan(event.id).then((saved) => {
                  if (saved) {
                    onReviewQr(saved.qr.id);
                  }
                });
              }}
              onDismiss={() => {
                void dismissScan(event.id);
              }}
            />
          ))}
        </ListGroup>
      ) : (
        <Label muted>{messages.sheets.recent.empty}</Label>
      )}
      {hasMore && (
        <Action
          label={
            loading ? messages.app.working : messages.sheets.recent.loadMore
          }
          on={() => void loadMore()}
        />
      )}
      <Action
        variant="primary"
        label={messages.sheets.recent.addQr}
        on={() => openSheet({ kind: "add" })}
      />
    </>
  );
}
