import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { View } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useApp, useExitWrite } from "../../app/AppProvider";
import { findSavedQrByPayload } from "../library/queries";
import { inspectQrPayload } from "../qr/metadata";
import { suggestedPayeeCategory } from "../payees/categories";
import { payeeDisplayName } from "../payees/model";
import type { Payee, ScanEvent } from "../../types/models";
import { findMatchingPayeesFromIndex, indexSavedPayeeQrs } from "../payees/matching";
import type { PayeeMatchCandidate, PayeeMatchIndex } from "../payees/matching";
import type { AnchoredMenuItem } from "../../ui/components/AnchoredMenu";
import { ConnectedTabs } from "../../ui/components/ConnectedTabs";
import { useMessages } from "../../i18n/Localization";
import { spring, springs } from "../../ui/theme/motion";
import { shape, space, spacing } from "../../ui/theme/tokens";
import { EmptyState } from "../../ui/components/EmptyState";
import { ReducedMotion } from "../../ui/components/MotionPreference";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { ListGroup } from "../../ui/components/ListGroup";
import { Tap } from "../../ui/components/Tap";
import { row } from "../../ui/theme/layout";
import { useColors } from "../../ui/theme/ThemeProvider";
import { ProviderWordmark } from "../banks/ProviderBadge";
import { SplitButton } from "../../ui/components/SplitButton";
import { PayeePickerSheet } from "../payees/PayeePickerSheet";

const PAGE_SIZE = 100;

function ScanRow({
  event,
  compactTime,
  activePayeeCount,
  matchIndex,
  onOpen,
  onSaveNew,
  onSaveToPayee,
  onSaveToContact,
  onPickPayee,
  onEditBeforeSaving,
  onDismiss,
}: {
  readonly event: ScanEvent;
  readonly compactTime: boolean;
  readonly activePayeeCount: number;
  readonly matchIndex: PayeeMatchIndex;
  readonly onOpen: () => void;
  readonly onSaveNew: () => void;
  readonly onSaveToPayee: (payeeId: string) => void;
  readonly onSaveToContact: (category: "Personal" | "Business") => void;
  readonly onPickPayee: (suggested: ReadonlyArray<PayeeMatchCandidate>, selectedPayeeId?: string) => void;
  readonly onEditBeforeSaving: () => void;
  readonly onDismiss: () => void;
}) {
  const messages = useMessages();
  const colors = useColors();
  const { code, providerInfo } = inspectQrPayload(event.payload);
  const qrName = code?.qrName.trim() || undefined;
  const status = messages.sheets.recent.status[event.status];
  const eligible = code?.verdict === "eligible";
  const pending = event.status === "UNHANDLED";
  const payeeCopy = messages.sheets.payee;
  const match = useMemo(
    () =>
      pending && eligible && qrName
        ? findMatchingPayeesFromIndex(qrName, matchIndex)
        : { best: null, candidates: [] },
    [pending, eligible, qrName, matchIndex],
  );
  const autoMatch = match.best;
  const possibleMatches = autoMatch ? [] : match.candidates.slice(0, 2);
  const actionLabelTitle =
    qrName ?? providerInfo?.name ?? messages.sheets.recent.unknown;
  const meta = [
    messages.format.timestamp(event.timestamp, compactTime),
    !pending && status,
    autoMatch && payeeCopy.matchedPayeeShort(payeeDisplayName(autoMatch.payee)),
  ]
    .filter(Boolean)
    .join(" · ");

  const menuItems: Array<AnchoredMenuItem> = [];
  if (pending && eligible) {
    if (autoMatch) {
      menuItems.push({
        key: "save-new",
        label: payeeCopy.saveAsNew,
        icon: "Plus",
        on: onSaveNew,
      });
      if (activePayeeCount > 1) {
        menuItems.push({
          key: "choose-other",
          label: payeeCopy.chooseAnotherPayee,
          icon: "ArrowRightLeft",
          on: () => onPickPayee(match.candidates, autoMatch.payee.id),
        });
      }
    } else {
      for (const candidate of possibleMatches) {
        menuItems.push({
          key: `match:${candidate.payee.id}`,
          label: payeeCopy.addToPayee(payeeDisplayName(candidate.payee)),
          icon: "Plus",
          variant: "accent",
          on: () => onSaveToPayee(candidate.payee.id),
        });
      }
      if (activePayeeCount > possibleMatches.length) {
        menuItems.push({
          key: "choose-existing",
          label: payeeCopy.addToExisting,
          icon: "ArrowRightLeft",
          on: () => onPickPayee(match.candidates),
        });
      }
    }
    menuItems.push(
      {
        key: "save-contact",
        label: payeeCopy.saveToContact,
        icon: "Contact",
        on: () => onSaveToContact(suggestedPayeeCategory(code?.category)),
      },
      {
        key: "edit-first",
        label: payeeCopy.editBeforeSaving,
        icon: "Pencil",
        on: onEditBeforeSaving,
      },
    );
  }
  menuItems.push({
    key: "dismiss",
    label: messages.sheets.recent.dismiss,
    icon: "X",
    on: onDismiss,
  });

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
          menuTitle={
            autoMatch ? payeeDisplayName(autoMatch.payee) : undefined
          }
          menuSubtitle={
            autoMatch ? payeeCopy.matchedQr(autoMatch.matchedQrName) : undefined
          }
          primary={
            eligible
              ? {
                  icon: "Bookmark",
                  label: messages.sheets.stashes.save,
                  accessibilityLabel: autoMatch
                    ? payeeCopy.addToPayee(payeeDisplayName(autoMatch.payee))
                    : `${messages.sheets.stashes.save} · ${actionLabelTitle}`,
                  on: autoMatch
                    ? () => onSaveToPayee(autoMatch.payee.id)
                    : onSaveNew,
                }
              : undefined
          }
          menuLabel={messages.sheets.recent.actions + " · " + actionLabelTitle}
          items={menuItems}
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

export function ScanList({
  initialReview = false,
  footer,
}: {
  readonly initialReview?: boolean;
  readonly footer?: ReactNode;
}) {
  const messages = useMessages();
  const exitWrite = useExitWrite();
  const { state, engine, sheets, tell } = useApp();
  const reduced = useContext(ReducedMotion);
  const [reviewOnly, setReviewOnly] = useState(initialReview);
  const [pickingFor, setPickingFor] = useState<{
    readonly scanId: number;
    readonly suggested: ReadonlyArray<PayeeMatchCandidate>;
    readonly selectedPayeeId?: string;
  }>();
  const listRef = useRef<ViewRef>(null);
  const lastTabRef = useRef(reviewOnly);

  const matchIndex = useMemo(
    () => indexSavedPayeeQrs(state.payees, state.items),
    [state.payees, state.items],
  );
  const activePayeeCount = useMemo(() => {
    const ids = new Set<string>();
    for (const item of state.items) {
      if (item.kind === "qr") {
        ids.add(item.payeeId);
      }
    }
    return state.payees.filter((p) => ids.has(p.id)).length;
  }, [state.items, state.payees]);

  const openSaved = (qrId: string) => {
    sheets.openSheet({
      kind: "qr",
      qrId,
      view: "details",
      justSaved: true,
    });
  };

  const saveScanNew = (scanId: number) => {
    void exitWrite(() => engine.saveScan(scanId)).then((saved) => {
      if (saved) {
        openSaved(saved.qr.id);
      }
    });
  };

  const saveScanToPayee = (scanId: number, payeeId: string) => {
    void exitWrite(() => engine.saveScan(scanId, payeeId)).then((saved) => {
      if (saved) {
        openSaved(saved.qr.id);
      }
    });
  };

  const saveScanToContact = async (
    scanId: number,
    category: "Personal" | "Business",
  ) => {
    try {
      const picked = await engine.pickContact();
      if (!picked) {
        return;
      }
      const existing = engine
        .getState()
        .payees.find((p) => p.lookupKey === picked.lookupKey);
      const saved = await exitWrite(() =>
        existing
          ? engine.saveScan(scanId, existing.id)
          : engine.saveScan(scanId, {
              name: "",
              category,
              contact: picked,
            }),
      );
      if (saved) {
        openSaved(saved.qr.id);
      }
    } catch {
      tell(messages.sheets.payee.contactFailed);
    }
  };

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
                activePayeeCount={activePayeeCount}
                matchIndex={matchIndex}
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
                onSaveNew={() => saveScanNew(event.id)}
                onSaveToPayee={(payeeId) => saveScanToPayee(event.id, payeeId)}
                onSaveToContact={(category) =>
                  void saveScanToContact(event.id, category)
                }
                onPickPayee={(suggested, selectedPayeeId) =>
                  setPickingFor({
                    scanId: event.id,
                    suggested,
                    selectedPayeeId,
                  })
                }
                onEditBeforeSaving={() =>
                  sheets.openSheet({
                    kind: "scan",
                    scanId: event.id,
                    view: "save",
                  })
                }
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
      {pickingFor && (
        <PayeePickerSheet
          payees={state.payees}
          items={state.items}
          suggested={pickingFor.suggested}
          selectedPayeeId={pickingFor.selectedPayeeId}
          onSettle={(picked: Payee | null) => {
            const scanId = pickingFor.scanId;
            setPickingFor(undefined);
            if (picked) {
              saveScanToPayee(scanId, picked.id);
            }
          }}
        />
      )}
    </>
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
