import { useContext, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { findSavedQrByPayload, inspectQrPayload } from "../../domain/library";
import type { ScanEvent } from "../../domain/model";
import { ConnectedTabs } from "../primitives/ConnectedTabs";
import { useMessages } from "../../theme/Localization";
import { spring, springs } from "../../theme/motion";
import { shape, space, spacing } from "../../theme/tokens";
import { EmptyState } from "../primitives/EmptyState";
import { ReducedMotion } from "../primitives/MotionPreference";
import {
  Button,
  Glyph,
  Label,
  ListGroup,
  Tap,
  row,
  useColors,
} from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { SplitButton } from "../primitives/SplitButton";

const PAGE_SIZE = 100;

function ScanRow({
  event,
  compactTime,
  onOpen,
  onSave,
  onDismiss,
}: {
  readonly event: ScanEvent;
  readonly compactTime: boolean;
  readonly onOpen: () => void;
  readonly onSave: () => void;
  readonly onDismiss: () => void;
}) {
  const messages = useMessages();
  const colors = useColors();
  const { code, providerInfo } = inspectQrPayload(event.payload);
  const qrName = code?.qrName.trim() || undefined;
  const status = messages.sheets.recent.status[event.status];
  const eligible = code?.verdict === "eligible";
  const pending = event.status === "UNHANDLED";
  const actionLabelTitle =
    qrName ?? providerInfo?.name ?? messages.sheets.recent.unknown;
  const meta = [
    messages.format.timestamp(event.timestamp, compactTime),
    !pending && status,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      layout={{
        ...row,
        gap: spacing.sm,
        paddingLeft: spacing.lg,
        paddingRight: pending ? spacing.sm : spacing.md,
        paddingVertical: spacing.sm,
        minHeight: 68,
      }}
      style={{
        background: colors.card,
        cornerRadius: space.inner,
      }}
    >
      <Tap
        testID="scan-row"
        feedback="row"
        on={onOpen}
        layout={{
          flex: 1,
          minWidth: 0,
          justifyContent: "center",
          minHeight: 52,
          paddingVertical: spacing.xs,
          gap: spacing.xxs,
        }}
        style={{ cornerRadius: shape.medium }}
      >
        {providerInfo ? (
          <>
            <ProviderWordmark
              provider={providerInfo}
              height={18}
              maxWidth={140}
            />
            {qrName && (
              <Label font="bodySmall" color={colors.onSurface} lines={1}>
                {qrName}
              </Label>
            )}
          </>
        ) : (
          <Label font="titleMedium" color={colors.onSurface} lines={1}>
            {qrName ?? messages.sheets.recent.unknown}
          </Label>
        )}
        <Label color={colors.onSurfaceVariant} font="bodySmall" lines={1}>
          {meta}
        </Label>
      </Tap>
      {pending ? (
        <SplitButton
          menuTestID={eligible ? "unsaved-save-menu" : "unsaved-more"}
          primary={
            eligible
              ? {
                  icon: "Bookmark",
                  label: messages.sheets.stashes.save,
                  on: onSave,
                }
              : undefined
          }
          menuLabel={messages.sheets.recent.actions + " · " + actionLabelTitle}
          items={[
            {
              label: messages.sheets.recent.dismiss,
              icon: "X",
              on: onDismiss,
            },
          ]}
        />
      ) : (
        <Glyph name="ChevronRight" size={18} color={colors.onSurfaceVariant} />
      )}
    </View>
  );
}

function ScanFilterTabs({
  reviewOnly,
  pendingCount,
  onChange,
}: {
  readonly reviewOnly: boolean;
  readonly pendingCount: number;
  readonly onChange: (review: boolean) => void;
}) {
  const messages = useMessages();
  const unsaved = messages.sheets.recent.status.UNHANDLED;
  return (
    <ConnectedTabs
      first={{
        testID: "recent-tab-all",
        label: messages.sheets.recent.all,
        onSelect: () => onChange(false),
      }}
      second={{
        testID: "recent-tab-review",
        label: pendingCount > 0 ? `${unsaved} · ${pendingCount}` : unsaved,
        onSelect: () => onChange(true),
      }}
      secondSelected={reviewOnly}
    />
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
  initialReview = false,
  footer,
}: {
  readonly initialReview?: boolean;
  readonly footer?: ReactNode;
}) {
  const messages = useMessages();
  const { state, engine, sheets } = useApp();
  const reduced = useContext(ReducedMotion);
  const [reviewOnly, setReviewOnly] = useState(initialReview);
  const listRef = useRef<ViewRef>(null);
  const lastTabRef = useRef(reviewOnly);

  useLayoutEffect(() => {
    const previous = lastTabRef.current;
    lastTabRef.current = reviewOnly;
    const node = listRef.current;
    if (!node || reduced || previous === reviewOnly) {
      return;
    }
    const direction = reviewOnly ? 1 : -1;
    node.opacity = 0.6;
    node.setTranslation(direction * 14, 0, 0);
    spring(node, springs.fastSpatial, false, () => {
      node.opacity = 1;
      node.setTranslation(0, 0, 0);
    });
  }, [reduced, reviewOnly]);
  const events = state.history;
  const pending = [
    ...new Map(
      events
        .filter((event) => event.status === "UNHANDLED")
        .map((event) => [event.payload, event]),
    ).values(),
  ];
  const visible = reviewOnly ? pending : events;
  const {
    loading,
    hasMore: pageHasMore,
    loadMore,
  } = useScanPages(state.history.length, engine.loadHistoryPage);

  return (
    <>
      <ScanFilterTabs
        reviewOnly={reviewOnly}
        pendingCount={state.unhandledScanCount}
        onChange={setReviewOnly}
      />
      <View ref={listRef}>
        {visible.length > 0 ? (
          <ListGroup>
            {visible.map((event) => (
              <ScanRow
                key={event.id}
                event={event}
                compactTime={reviewOnly}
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
        ) : (
          <EmptyState
            icon={reviewOnly ? "Check" : "History"}
            title={
              reviewOnly
                ? messages.sheets.stashes.done
                : messages.sheets.recent.emptyTitle
            }
            message={reviewOnly ? "" : messages.sheets.recent.empty}
          />
        )}
      </View>
      {(reviewOnly
        ? pending.length < state.unhandledScanCount && pageHasMore
        : pageHasMore) && (
        <Button
          variant="secondary"
          label={
            loading ? messages.app.working : messages.sheets.recent.loadMore
          }
          on={() => {
            void loadMore();
          }}
        />
      )}
      {footer}
    </>
  );
}

export function Stashes() {
  const { state } = useApp();
  if (!state.ready) {
    return null;
  }
  return <ScanList initialReview />;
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
          testID: "recent-add-qr",
          label: messages.sheets.recent.addQr,
          icon: "Plus",
          onPress: () => sheets.openSheet({ kind: "add" }),
        }}
      />
    );
  }

  return (
    <ScanList
      footer={
        <View layout={{ marginTop: spacing.xs }}>
          <Button
            variant="secondary"
            icon="Plus"
            label={messages.sheets.recent.addQr}
            on={() => sheets.openSheet({ kind: "add" })}
          />
        </View>
      }
    />
  );
}
