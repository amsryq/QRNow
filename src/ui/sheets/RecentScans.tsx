import { useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useApp } from "../../app/AppProvider";
import {
  findSavedQrByPayload,
  inspectQrPayload,
} from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, ScanEvent } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { EmptyState } from "../primitives/EmptyState";
import {
  Button,
  IconButton,
  Label,
  row,
  Tap,
  useColors,
} from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";

const PAGE_SIZE = 100;

function HistoryRow({
  stashed = false,
  event,
  expanded,
  onToggle,
  payees,
  onOpen,
  onSave,
  onDismiss,
}: {
  readonly stashed?: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly event: ScanEvent;
  readonly payees: ReadonlyArray<Payee>;
  readonly onOpen: () => void;
  readonly onSave: () => void;
  readonly onDismiss: () => void;
}) {
  const messages = useMessages();
  const colors = useColors();
  const { code, providerInfo } = inspectQrPayload(event.payload);
  const payee = event.payeeId
    ? payees.find((item) => item.id === event.payeeId)
    : undefined;
  const qrName = code?.qrName.trim() || undefined;
  const contact = payee ? payeeDisplayName(payee) : undefined;
  const status = messages.sheets.recent.status[event.status];
  const eligible = code?.verdict === "eligible";
  const actionLabelTitle =
    contact ??
    providerInfo?.name ??
    qrName ??
    messages.sheets.recent.unknown;

  const pending = event.status === "UNHANDLED";
  const showActions = pending && expanded && !stashed;
  return (
    <View
      style={{
        paddingHorizontal: stashed ? 0 : 12,
        backgroundColor: showActions ? colors.surface : colors.paper,
        borderRadius: showActions ? 16 : 0,
        borderBottomWidth: showActions ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: colors.line,
      }}
    >
      <View style={row}>
        <Tap on={onOpen} style={{ ...row, flex: 1, paddingVertical: 16 }}>
          {!stashed && (
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: pending ? colors.blue : "transparent",
              }}
            />
          )}
          <View style={{ flex: 1, gap: 5 }}>
            {contact ? (
              <>
                <Label font={stashed ? "name" : "item"}>{contact}</Label>
                {providerInfo && (
                  <ProviderWordmark
                    provider={providerInfo}
                    height={18}
                    maxWidth={140}
                  />
                )}
              </>
            ) : providerInfo ? (
              <ProviderWordmark
                provider={providerInfo}
                height={stashed ? 20 : 22}
                maxWidth={stashed ? 152 : 164}
              />
            ) : (
              <Label font={stashed ? "name" : "item"}>
                {qrName ?? messages.sheets.recent.unknown}
              </Label>
            )}
            <Label muted font="meta">
              {[
                messages.format.timestamp(event.timestamp, stashed),
                !pending && status,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Label>
          </View>
        </Tap>
        {stashed && eligible && (
          <Tap
            on={onSave}
            accessibilityRole="button"
            accessibilityLabel={
              messages.sheets.recent.save + " · " + actionLabelTitle
            }
            style={{
              minWidth: 48,
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Label font="item" color={colors.blue}>
              {messages.sheets.stashes.save}
            </Label>
          </Tap>
        )}
        {stashed && (
          <IconButton
            icon="EllipsisVertical"
            label={messages.sheets.recent.actions + " · " + actionLabelTitle}
            expanded={expanded}
            on={onToggle}
          />
        )}
        {!stashed && pending && (
          <View
            style={{ transform: [{ rotate: expanded ? "-90deg" : "90deg" }] }}
          >
            <IconButton
              icon="ChevronRight"
              label={messages.sheets.recent.actions + " · " + actionLabelTitle}
              expanded={expanded}
              on={onToggle}
            />
          </View>
        )}
      </View>
      {stashed && expanded && (
        <View style={{ alignItems: "flex-end" }}>
          <Button
            variant="ghost"
            label={messages.sheets.recent.dismiss}
            on={onDismiss}
          />
        </View>
      )}
      {showActions && (
        <View style={{ ...row, flexWrap: "wrap", paddingBottom: 12 }}>
          {eligible && (
            <View style={{ flexGrow: 1, minWidth: 160 }}>
              <Button
                variant="primary"
                icon="Bookmark"
                label={messages.sheets.recent.save}
                on={onSave}
              />
            </View>
          )}
          <Button
            variant="ghost"
            label={messages.sheets.recent.dismiss}
            on={onDismiss}
          />
        </View>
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
  readonly footer?: ReactNode;
}) {
  const messages = useMessages();
  const { state, engine, sheets } = useApp();
  const colors = useColors();
  const [reviewOnly, setReviewOnly] = useState(false);
  const pending = events.filter((event) => event.status === "UNHANDLED");
  const [expandedId, setExpandedId] = useState<number | undefined>(
    stashed ? undefined : pending[0]?.id,
  );
  const visible = reviewOnly ? pending : events;
  const {
    loading,
    hasMore: pageHasMore,
    loadMore,
  } = useScanPages(state.history.length, engine.loadHistoryPage);

  return (
    <>
      {lead && <Label muted>{lead}</Label>}
      {events.length > 0 && (
        <View style={{ gap: stashed ? 0 : 4 }}>
          {!stashed && (
            <View
              style={{
                ...row,
                gap: 20,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.line,
              }}
            >
              {[false, true].map((review) => (
                <Tap
                  key={String(review)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: review === reviewOnly }}
                  on={() => setReviewOnly(review)}
                  style={{
                    minHeight: 48,
                    justifyContent: "center",
                    borderBottomWidth: 2,
                    borderBottomColor:
                      review === reviewOnly ? colors.blue : "transparent",
                  }}
                >
                  <Label
                    font="item"
                    color={
                      review === reviewOnly ? colors.blue : colors.secondary
                    }
                  >
                    {review
                      ? messages.sheets.recent.status.UNHANDLED +
                        " · " +
                        state.unhandledScanCount
                      : messages.sheets.recent.all}
                  </Label>
                </Tap>
              ))}
            </View>
          )}
          {reviewOnly && !state.unhandledScanCount && (
            <Label muted>{messages.sheets.stashes.done}</Label>
          )}
          {visible.map((event) => (
            <HistoryRow
              key={event.id}
              event={event}
              expanded={event.id === expandedId}
              onToggle={() =>
                setExpandedId(event.id === expandedId ? undefined : event.id)
              }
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
        </View>
      )}
      {(reviewOnly
        ? pending.length < state.unhandledScanCount && pageHasMore
        : (hasMore ?? pageHasMore)) && (
        <Button
          variant="secondary"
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
  const { state } = useApp();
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
      lead={pending.length ? undefined : copy.done}
      hasMore={pending.length < state.unhandledScanCount}
    />
  );
}

export function RecentScans() {
  const messages = useMessages();
  const { state, sheets } = useApp();

  if (!state.ready) {
    return null;
  }
  if (!state.history.length) {
    return (
      <EmptyState
        icon="History"
        title={messages.sheets.recent.emptyTitle}
        message={messages.sheets.recent.empty}
        action={{
          label: messages.sheets.recent.addQr,
          icon: "Plus",
          onPress: () => sheets.openSheet({ kind: "add" }),
        }}
      />
    );
  }

  return (
    <ScanList
      events={state.history}
      footer={
        <Button
          variant="primary"
          label={messages.sheets.recent.addQr}
          on={() => sheets.openSheet({ kind: "add" })}
        />
      }
    />
  );
}
