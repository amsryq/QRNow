import { useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useApp } from "../../app/AppProvider";
import { eligibility, formatQrTag } from "../../domain/duitnow";
import { findSavedQrByPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, ScanEvent } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Action, Glyph, Label, ListGroup, Tap, useColors } from "../primitives/kit";

const PAGE_SIZE = 100;

const circleButton = {
  width: 44,
  height: 44,
  borderRadius: 22,
  alignItems: "center",
  justifyContent: "center",
} as const;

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
              style={{ ...circleButton, backgroundColor: colors.fill }}
            >
              <Glyph name="Bookmark" color={colors.onFill} size={19} />
            </Tap>
          )}
          <Tap
            accessibilityLabel={messages.sheets.recent.dismiss}
            on={onDismiss}
            style={{ ...circleButton, backgroundColor: colors.selected }}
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

function ScanList({
  events,
  stashed = false,
  lead,
  hasMore,
  footer,
}: {
  readonly events: ReadonlyArray<ScanEvent>;
  readonly stashed?: boolean;
  readonly lead?: string;
  readonly hasMore?: boolean;
  readonly footer: ReactNode;
}) {
  const messages = useMessages();
  const { state, engine, sheets } = useApp();
  const { loading, hasMore: pageHasMore, loadMore } = useScanPages(
    state.history.length,
    engine.loadHistoryPage,
  );

  return (
    <>
      {lead && <Label muted>{lead}</Label>}
      {events.length > 0 && (
        <ListGroup>
          {events.map((event) => (
            <HistoryRow
              key={event.id}
              event={event}
              payees={state.payees}
              stashed={stashed}
              onOpen={() => {
                if (event.status === "SAVED") {
                  const saved = findSavedQrByPayload(
                    state.items,
                    event.payload,
                  );
                  if (saved) {
                    sheets.openSheet({
                      kind: "qr",
                      qrId: saved.id,
                      view: "details",
                    });
                    return;
                  }
                }
                sheets.openSheet({ kind: "scan", scanId: event.id });
              }}
              onSave={() => {
                void engine.saveScan(event.id).then((saved) => {
                  if (saved) {
                    sheets.reviewQr(saved.qr.id);
                  }
                });
              }}
              onDismiss={() => {
                void engine.dismissScan(event.id);
              }}
            />
          ))}
        </ListGroup>
      )}
      {(hasMore ?? pageHasMore) && (
        <Action
          label={
            loading ? messages.app.working : messages.sheets.recent.loadMore
          }
          on={() => void loadMore()}
        />
      )}
      {footer}
    </>
  );
}

export function Stashes() {
  const messages = useMessages();
  const copy = messages.sheets.stashes;
  const { state, sheets } = useApp();
  const pending = [
    ...new Map(
      state.history
        .filter((event) => event.status === "UNHANDLED")
        .map((event) => [event.payload, event]),
    ).values(),
  ];

  return (
    <ScanList
      stashed
      events={pending}
      lead={pending.length ? copy.subtitle : copy.done}
      hasMore={pending.length < state.unhandledScanCount}
      footer={
        <Action
          label={pending.length ? copy.later : copy.close}
          on={sheets.close}
        />
      }
    />
  );
}

export function RecentScans() {
  const messages = useMessages();
  const { state, sheets } = useApp();

  return (
    <ScanList
      events={state.history}
      lead={state.history.length ? undefined : messages.sheets.recent.empty}
      footer={
        <Action
          variant="primary"
          label={messages.sheets.recent.addQr}
          on={() => sheets.openSheet({ kind: "add" })}
        />
      }
    />
  );
}
