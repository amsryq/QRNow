import { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  GestureRecognizerState,
  LongPressGestureRecognizer,
  TapGestureRecognizer,
  View,
  processColor,
} from "nitro-ui-renderer";
import type { Animator, Corner, ViewRef } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { findSavedQrByPayload, inspectQrPayload } from "../../domain/library";
import type { ScanEvent } from "../../domain/model";
import { libraryStore } from "../../host/store";
import { useMessages } from "../../theme/Localization";
import { spring, springs, timed, tween } from "../../theme/motion";
import { shape, space, spacing, stateLayer } from "../../theme/tokens";
import { EmptyState } from "../primitives/EmptyState";
import { ReducedMotion } from "../primitives/MotionPreference";
import {
  Button,
  Glyph,
  Label,
  ListGroup,
  Tap,
  fillLayout,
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

function ConnectedTab({
  testID,
  label,
  selected,
  outer,
  onSelect,
}: {
  readonly testID: string;
  readonly label: string;
  readonly selected: boolean;
  readonly outer: ReadonlyArray<Corner>;
  readonly onSelect: () => void;
}) {
  const colors = useColors();
  const reduced = useContext(ReducedMotion);
  const viewRef = useRef<ViewRef | null>(null);
  const fillRef = useRef<ViewRef>(null);
  const layerRef = useRef<ViewRef>(null);
  const radiusAnimRef = useRef<Animator | undefined>(undefined);
  const bgAnimRef = useRef<Animator | undefined>(undefined);
  const layerAnimRef = useRef<Animator | undefined>(undefined);
  const onSelectRef = useRef(onSelect);
  const selectedRef = useRef(selected);
  const holdingRef = useRef(false);
  const mountedRef = useRef(false);

  const bg = selected ? colors.primaryContainer : colors.surfaceContainerHigh;
  const fg = selected ? colors.onPrimaryContainer : colors.onSurfaceVariant;
  const targetRadius = selected ? 22 : shape.small;

  useLayoutEffect(() => {
    onSelectRef.current = onSelect;
    selectedRef.current = selected;
  });

  const attachRef = useCallback(
    (view: ViewRef | null) => {
      viewRef.current = view;
      if (view && typeof libraryStore.describeControl === "function") {
        libraryStore.describeControl(view, label, testID, true, () =>
          onSelectRef.current(),
        );
      }
    },
    [label, testID],
  );

  // Drive cornerRadius and background color imperatively (like LibraryDock's
  // FAB) so React prop commits never snap the value before the spring starts.
  useLayoutEffect(() => {
    const view = viewRef.current;
    const fill = fillRef.current;
    const targetBg = processColor(bg);
    const initial = !mountedRef.current;
    mountedRef.current = true;
    radiusAnimRef.current?.stopAnimation(true);
    bgAnimRef.current?.stopAnimation(true);
    if (initial || reduced) {
      if (view) {
        view.cornerRadius = targetRadius;
        view.setScale(1, 1, 1);
      }
      if (fill) {
        fill.setBackgroundColor(targetBg);
      }
      return;
    }
    if (view) {
      radiusAnimRef.current = spring(view, springs.fastSpatial, false, () => {
        view.cornerRadius = targetRadius;
        view.setScale(1, 1, 1);
      });
    }
    if (fill) {
      bgAnimRef.current = spring(fill, springs.fastEffects, false, () => {
        fill.setBackgroundColor(targetBg);
      });
    }
  }, [bg, reduced, targetRadius]);

  const gestures = useMemo(() => {
    const beginHold = () => {
      holdingRef.current = true;
      const view = viewRef.current;
      const layer = layerRef.current;
      layerAnimRef.current?.stopAnimation(true);
      if (reduced) {
        if (layer) {
          layer.opacity = stateLayer.pressed;
        }
        return;
      }
      if (layer) {
        layerAnimRef.current = spring(layer, springs.fastEffects, false, () => {
          layer.opacity = stateLayer.pressed;
        });
      }
      if (view) {
        const pressedRadius = selectedRef.current
          ? shape.medium
          : shape.extraSmall;
        radiusAnimRef.current?.stopAnimation(true);
        radiusAnimRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(0.97, 0.97, 1);
          view.cornerRadius = pressedRadius;
        });
      }
    };

    const endHold = () => {
      if (!holdingRef.current) {
        return;
      }
      holdingRef.current = false;
      const view = viewRef.current;
      const layer = layerRef.current;
      const restRadius = selectedRef.current ? 22 : shape.small;
      layerAnimRef.current?.stopAnimation(true);
      if (reduced) {
        if (layer) {
          layer.opacity = 0;
        }
        return;
      }
      if (layer) {
        layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
          layer.opacity = 0;
        });
      }
      if (view) {
        radiusAnimRef.current?.stopAnimation(true);
        radiusAnimRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(1, 1, 1);
          view.cornerRadius = restRadius;
        });
      }
    };

    const tap = new TapGestureRecognizer();
    tap.onTap = () => {
      const wasHolding = holdingRef.current;
      holdingRef.current = false;
      const layer = layerRef.current;
      if (layer && !reduced) {
        layerAnimRef.current?.stopAnimation(true);
        layer.opacity = stateLayer.pressed;
        layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
          layer.opacity = 0;
        });
      }
      const view = viewRef.current;
      if (view && !reduced && !wasHolding) {
        const pressedRadius = selectedRef.current
          ? shape.medium
          : shape.extraSmall;
        radiusAnimRef.current?.stopAnimation(true);
        view.setScale(0.97, 0.97, 1);
        view.cornerRadius = pressedRadius;
        if (selectedRef.current) {
          radiusAnimRef.current = spring(
            view,
            springs.fastSpatial,
            false,
            () => {
              view.setScale(1, 1, 1);
              view.cornerRadius = 22;
            },
          );
        }
      }
      onSelectRef.current();
    };

    const press = new LongPressGestureRecognizer();
    press.minimumPressDuration = 0.04;
    press.allowableMovement = 10;
    press.shouldRecognizeSimultaneouslyWith = () => true;
    press.onLongPress = (recognizer) => {
      if (recognizer.state === GestureRecognizerState.Began) {
        beginHold();
      } else if (
        recognizer.state === GestureRecognizerState.Ended ||
        recognizer.state === GestureRecognizerState.Cancelled
      ) {
        endHold();
      }
    };
    return [tap, press];
  }, [reduced]);

  return (
    <View
      ref={attachRef}
      gestureRecognizers={gestures}
      layout={{
        flex: 1,
        minHeight: 44,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: spacing.md,
        overflow: "hidden",
      }}
    >
      <View
        ref={fillRef}
        isUserInteractionEnabled={false}
        layout={fillLayout}
        style={{
          cornerRadius: 22,
          maskedCorners: [...outer],
        }}
      />
      <Label
        font={selected ? "labelLargeEmphasized" : "labelLarge"}
        color={fg}
        lines={1}
        align="center"
      >
        {label}
      </Label>
      <View
        ref={layerRef}
        isUserInteractionEnabled={false}
        layout={fillLayout}
        style={{
          background: fg,
          opacity: 0,
        }}
      />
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
  const tabs: ReadonlyArray<{
    readonly review: boolean;
    readonly testID: string;
    readonly label: string;
    readonly outer: ReadonlyArray<Corner>;
  }> = [
    {
      review: false,
      testID: "recent-tab-all",
      label: messages.sheets.recent.all,
      outer: ["topLeft", "bottomLeft"],
    },
    {
      review: true,
      testID: "recent-tab-review",
      label:
        pendingCount > 0
          ? `${messages.sheets.recent.status.UNHANDLED} · ${pendingCount}`
          : messages.sheets.recent.status.UNHANDLED,
      outer: ["topRight", "bottomRight"],
    },
  ];

  return (
    <View layout={{ flexDirection: "row", gap: spacing.xxs }}>
      {tabs.map((tab) => (
        <ConnectedTab
          key={tab.testID}
          testID={tab.testID}
          label={tab.label}
          selected={tab.review === reviewOnly}
          outer={tab.outer}
          onSelect={() => onChange(tab.review)}
        />
      ))}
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
