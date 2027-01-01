import { useMemo, useState } from "react";
import { findSavedQrByPayload } from "../../src/features/library/queries";
import { inspectQrPayload } from "../../src/features/qr/metadata";
import { suggestedPayeeCategory } from "../../src/features/payees/categories";
import { payeeDisplayName } from "../../src/features/payees/model";
import {
  findMatchingPayeesFromIndex,
  indexSavedPayeeQrs,
} from "../../src/features/payees/matching";
import type {
  PayeeMatchCandidate,
  PayeeMatchIndex,
} from "../../src/features/payees/matching";
import {
  buildScanPrimaryAction,
  buildScanSaveMenu,
  countActivePayees,
} from "../../src/features/scan/saveActions";
import type { LibraryState } from "../../src/app/libraryEngine";
import type { SheetController } from "../../src/app/navigation/sheetState";
import type { AppMessages } from "../../src/i18n/messages";
import type { ScanEvent } from "../../src/types/models";
import { engine } from "../platform";
import {
  Button,
  ConnectedTabs,
  EmptyState,
  Icon,
  ListGroup,
  ListRow,
  SplitButton,
} from "../ui/primitives";
import { ProviderWordmark } from "../ui/ProviderBadge";
import { QrCardFrame, QrPreview } from "../components/QrPreview";
import { PayeePickerSheet } from "./Pickers";
import { PayeeEditor, QrInfoDetails } from "./QrSheets";

const PAGE_SIZE = 100;

export function ScanReviewSheet({
  scanId,
  view,
  state,
  m,
  dark,
  sheets,
  tell,
}: {
  readonly scanId: number;
  readonly view: "review" | "preview" | "info" | "save";
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
}) {
  const [payeePickerOpen, setPayeePickerOpen] = useState(false);
  const copy = m.sheets.payee;

  const matchIndex = useMemo(
    () => indexSavedPayeeQrs(state.payees, state.items),
    [state.payees, state.items],
  );
  const activePayeeCount = useMemo(
    () => countActivePayees(state.payees, state.items),
    [state.items, state.payees],
  );

  const event = state.history.find((item) => item.id === scanId);
  const inspected = event ? inspectQrPayload(event.payload) : null;
  const code = inspected?.code ?? null;
  const providerInfo = inspected?.providerInfo ?? null;

  if (!event || !code) {
    return <p className="muted-copy">{m.sheets.entry.qrUnavailable}</p>;
  }

  if (view === "info") {
    return <QrInfoDetails code={code} m={m} dark={dark} />;
  }
  if (view === "save") {
    return (
      <PayeeEditor
        key={event.id}
        scanId={event.id}
        manualName={code.qrName.trim()}
        initialCategory={suggestedPayeeCategory(code.category)}
        m={m}
        sheets={sheets}
        tell={tell}
      />
    );
  }
  if (view === "preview" && code.verdict === "eligible") {
    return (
      <div className="sheet-stack">
        <QrPreview
          full
          name={code.qrName}
          provider={providerInfo}
          raw={code.raw}
          m={m}
          tell={tell}
        />
      </div>
    );
  }

  const savedMatch = findSavedQrByPayload(state.items, event.payload);
  const addEntry = sheets.stack.find((e) => e.sheet.kind === "add");
  const owner =
    addEntry?.sheet.kind === "add" ? addEntry.sheet.payeeId : undefined;

  const onDismiss =
    event.status === "UNHANDLED"
      ? () => {
          void engine.dismissScan(event.id).then((dismissed) => {
            if (dismissed) {
              if (owner && addEntry) {
                sheets.dismiss(addEntry.id);
              } else {
                sheets.close();
              }
            }
          });
        }
      : undefined;

  if (!savedMatch && code.verdict === "eligible" && view === "review") {
    const match = code.qrName
      ? findMatchingPayeesFromIndex(code.qrName, matchIndex)
      : { best: null, candidates: [] };

    const saveToNew = () => {
      void engine.saveScan(event.id).then((saved) => {
        if (saved) {
          sheets.savedScan(event.id, saved.qr.id);
        }
      });
    };
    const saveToPayee = (payeeId: string) => {
      void engine.saveScan(event.id, payeeId).then((saved) => {
        if (saved) {
          sheets.savedScan(event.id, saved.qr.id);
        }
      });
    };

    const autoMatch = owner ? null : match.best;
    const primaryAction = buildScanPrimaryAction({
      autoMatch,
      messages: m,
      onSaveNew: saveToNew,
      onSaveToPayee: saveToPayee,
    });
    const menuItems = buildScanSaveMenu({
      autoMatch,
      candidates: owner ? [] : match.candidates,
      activePayeeCount,
      includeTestIDs: true,
      messages: m,
      onSaveNew: saveToNew,
      onSaveToPayee: saveToPayee,
      onPickPayee: () => setPayeePickerOpen(true),
      onEditBeforeSaving: () =>
        sheets.openSheet({ kind: "scan", scanId: event.id, view: "save" }),
    });

    return (
      <div className="compact-scan-body">
        <div className="compact-scan-card-wrap">
          <QrCardFrame glow="compact" width={224}>
            <QrPreview
              deck
              raw={event.payload}
              name={code.qrName}
              provider={providerInfo}
              m={m}
              tell={tell}
              onExpand={() =>
                sheets.openSheet({ kind: "scan", scanId, view: "preview" })
              }
            />
          </QrCardFrame>
        </div>

        <div className="compact-scan-actions">
          <Button
            variant="outlined"
            label={copy.dismiss}
            minHeight={52}
            onClick={onDismiss ?? sheets.back}
          />
          {owner ? (
            <Button
              variant="primary"
              icon="Check"
              label={copy.save}
              grow
              minHeight={52}
              onClick={() => saveToPayee(owner)}
            />
          ) : (
            <SplitButton
              fill
              minHeight={52}
              menuTestID="scan-save-options"
              menuLabel={copy.saveOptions}
              menuTitle={
                autoMatch ? payeeDisplayName(autoMatch.payee) : undefined
              }
              menuSubtitle={
                autoMatch ? copy.matchedQr(autoMatch.matchedQrName) : undefined
              }
              primary={primaryAction}
              items={menuItems}
            />
          )}
        </div>

        {payeePickerOpen && (
          <PayeePickerSheet
            payees={state.payees}
            items={state.items}
            suggested={match.candidates}
            selectedPayeeId={autoMatch?.payee.id}
            m={m}
            onSettle={(picked) => {
              setPayeePickerOpen(false);
              if (picked) {
                saveToPayee(picked.id);
              }
            }}
          />
        )}
      </div>
    );
  }

  if (code.verdict !== "eligible") {
    return (
      <div className="sheet-stack">
        <div className="info-card">
          {code.amountSen !== null && (
            <>
              <div className="restricted-amount">
                {m.format.amountFromSen(code.amountSen)}
              </div>
              <div className="hairline" />
            </>
          )}
          <ProviderWordmark
            provider={providerInfo}
            height={24}
            maxWidth={184}
            dark={dark}
            fallbackLabel={m.library.unknownProvider}
          />
          {code.reference && (
            <>
              <div className="hairline" />
              <div className="info-row">
                <div className="info-label">
                  {m.sheets.entry.referenceLabel}
                </div>
                <div className="info-val">{code.reference}</div>
              </div>
            </>
          )}
        </div>

        {code.sensitivePaths.length > 0 && (
          <div className="banner banner-error">
            <Icon name="Info" size={16} />
            <span>{m.sheets.entry.sensitiveWarning}</span>
          </div>
        )}

        <div className="banner banner-warning">
          <Icon name="Info" size={16} />
          <span>
            {code.verdict === "dynamic"
              ? m.sheets.entry.dynamicNotice
              : m.sheets.entry.fixedNotice}
          </span>
        </div>

        <div className="sheet-stack-tight">
          <Button
            variant="primary"
            icon="ScanLine"
            label={m.sheets.entry.tryAnotherQr}
            onClick={() => sheets.openSheet({ kind: "add" })}
          />
          {onDismiss && (
            <Button
              variant="secondary"
              label={m.sheets.entry.dismissScan}
              onClick={onDismiss}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="sheet-stack">
      <div className="embedded-qr-shell">
        <QrPreview
          name={savedMatch?.qrNameOverride || code.qrName}
          raw={code.raw}
          provider={providerInfo}
          m={m}
          tell={tell}
          onExpand={() =>
            sheets.openSheet({ kind: "scan", scanId: event.id, view: "preview" })
          }
        />
      </div>
      <ListGroup>
        <ListRow
          icon="Share2"
          chevron
          label={m.sheets.entry.shareQr}
          onClick={() =>
            sheets.openSheet({ kind: "scan", scanId: event.id, view: "preview" })
          }
        />
        <ListRow
          icon="Info"
          chevron
          label={m.sheets.entry.qrInfo}
          onClick={() =>
            sheets.openSheet({ kind: "scan", scanId: event.id, view: "info" })
          }
        />
      </ListGroup>
      {onDismiss && (
        <ListGroup>
          <ListRow
            variant="destructive"
            icon="Trash2"
            label={m.sheets.entry.dismissScan}
            onClick={onDismiss}
          />
        </ListGroup>
      )}
    </div>
  );
}

function ScanRow({
  event,
  compactTime,
  activePayeeCount,
  matchIndex,
  m,
  dark,
  onOpen,
  onSaveNew,
  onSaveToPayee,
  onPickPayee,
  onEditBeforeSaving,
  onDismiss,
}: {
  readonly event: ScanEvent;
  readonly compactTime: boolean;
  readonly activePayeeCount: number;
  readonly matchIndex: PayeeMatchIndex;
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly onOpen: () => void;
  readonly onSaveNew: () => void;
  readonly onSaveToPayee: (payeeId: string) => void;
  readonly onPickPayee: (
    suggested: ReadonlyArray<PayeeMatchCandidate>,
    selectedPayeeId?: string,
  ) => void;
  readonly onEditBeforeSaving: () => void;
  readonly onDismiss: () => void;
}) {
  const { code, providerInfo } = inspectQrPayload(event.payload);
  const qrName = code?.qrName.trim() || undefined;
  const status = m.sheets.recent.status[event.status];
  const eligible = code?.verdict === "eligible";
  const pending = event.status === "UNHANDLED";
  const payeeCopy = m.sheets.payee;

  const match = useMemo(
    () =>
      pending && eligible && qrName
        ? findMatchingPayeesFromIndex(qrName, matchIndex)
        : { best: null, candidates: [] },
    [pending, eligible, qrName, matchIndex],
  );
  const autoMatch = match.best;
  const actionLabelTitle =
    qrName ?? providerInfo?.name ?? m.sheets.recent.unknown;
  const meta = [
    m.format.timestamp(event.timestamp, compactTime),
    !pending && status,
    autoMatch && payeeCopy.matchedPayeeShort(payeeDisplayName(autoMatch.payee)),
  ]
    .filter(Boolean)
    .join(" · ");

  const menuItems =
    pending && eligible
      ? buildScanSaveMenu({
          autoMatch,
          candidates: match.candidates,
          activePayeeCount,
          messages: m,
          onSaveNew,
          onSaveToPayee,
          onPickPayee: () =>
            onPickPayee(match.candidates, autoMatch?.payee.id),
          onEditBeforeSaving,
          onDismiss,
        })
      : [
          {
            key: "dismiss",
            label: m.sheets.recent.dismiss,
            icon: "X" as const,
            on: onDismiss,
          },
        ];

  return (
    <div className="scan-row">
      <button
        type="button"
        className="scan-row-main"
        data-testid="scan-row"
        onClick={onOpen}
      >
        {providerInfo ? (
          <>
            <ProviderWordmark
              provider={providerInfo}
              height={18}
              maxWidth={140}
              dark={dark}
            />
            {qrName && <span className="scan-row-qrname">{qrName}</span>}
          </>
        ) : (
          <span className="scan-row-title">
            {qrName ?? m.sheets.recent.unknown}
          </span>
        )}
        <span className="scan-row-meta">{meta}</span>
      </button>
      {pending ? (
        <SplitButton
          menuTestID={eligible ? "unsaved-save-menu" : "unsaved-more"}
          menuTitle={autoMatch ? payeeDisplayName(autoMatch.payee) : undefined}
          menuSubtitle={
            autoMatch ? payeeCopy.matchedQr(autoMatch.matchedQrName) : undefined
          }
          primary={
            eligible
              ? {
                  icon: "Bookmark",
                  label: m.sheets.stashes.save,
                  accessibilityLabel: autoMatch
                    ? payeeCopy.addToPayee(payeeDisplayName(autoMatch.payee))
                    : `${m.sheets.stashes.save} · ${actionLabelTitle}`,
                  on: autoMatch
                    ? () => onSaveToPayee(autoMatch.payee.id)
                    : onSaveNew,
                }
              : undefined
          }
          menuLabel={`${m.sheets.recent.actions} · ${actionLabelTitle}`}
          items={menuItems}
        />
      ) : (
        <Icon name="ChevronRight" size={18} className="muted-icon" />
      )}
    </div>
  );
}

export function RecentScansSheet({
  initialReview,
  state,
  m,
  dark,
  sheets,
}: {
  readonly initialReview: boolean;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly sheets: SheetController;
}) {
  const [reviewOnly, setReviewOnly] = useState(initialReview);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(state.history.length >= PAGE_SIZE);
  const [pickingFor, setPickingFor] = useState<{
    readonly scanId: number;
    readonly suggested: ReadonlyArray<PayeeMatchCandidate>;
    readonly selectedPayeeId?: string;
  }>();

  const matchIndex = useMemo(
    () => indexSavedPayeeQrs(state.payees, state.items),
    [state.payees, state.items],
  );
  const activePayeeCount = useMemo(
    () => countActivePayees(state.payees, state.items),
    [state.items, state.payees],
  );

  if (!initialReview && !state.history.length) {
    return (
      <EmptyState
        icon="History"
        title={m.sheets.recent.emptyTitle}
        message={m.sheets.recent.empty}
        action={{
          label: m.sheets.recent.addQr,
          icon: "Plus",
          onPress: () => sheets.openSheet({ kind: "add" }),
        }}
      />
    );
  }

  const events = state.history;
  const pending = [
    ...new Map(
      events
        .filter((e) => e.status === "UNHANDLED")
        .map((e) => [e.payload, e]),
    ).values(),
  ];
  const visible = reviewOnly ? pending : events;
  const unsaved = m.sheets.recent.status.UNHANDLED;

  const openSaved = (qrId: string) =>
    sheets.openSheet({ kind: "qr", qrId, view: "details", justSaved: true });

  const saveScanNew = (scanId: number) => {
    void engine.saveScan(scanId).then((saved) => {
      if (saved) {
        openSaved(saved.qr.id);
      }
    });
  };
  const saveScanToPayee = (scanId: number, payeeId: string) => {
    void engine.saveScan(scanId, payeeId).then((saved) => {
      if (saved) {
        openSaved(saved.qr.id);
      }
    });
  };

  return (
    <div className="sheet-stack">
      <ConnectedTabs
        first={{
          label: m.sheets.recent.all,
          onSelect: () => setReviewOnly(false),
        }}
        second={{
          label:
            state.unhandledScanCount > 0
              ? `${unsaved} · ${state.unhandledScanCount}`
              : unsaved,
          onSelect: () => setReviewOnly(true),
        }}
        secondSelected={reviewOnly}
      />

      {visible.length > 0 ? (
        <ListGroup>
          {visible.map((event) => (
            <ScanRow
              key={event.id}
              event={event}
              compactTime={reviewOnly}
              activePayeeCount={activePayeeCount}
              matchIndex={matchIndex}
              m={m}
              dark={dark}
              onOpen={() => {
                if (event.status === "SAVED") {
                  const saved = findSavedQrByPayload(state.items, event.payload);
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
              onPickPayee={(suggested, selectedPayeeId) =>
                setPickingFor({ scanId: event.id, suggested, selectedPayeeId })
              }
              onEditBeforeSaving={() =>
                sheets.openSheet({
                  kind: "scan",
                  scanId: event.id,
                  view: "save",
                })
              }
              onDismiss={() => void engine.dismissScan(event.id)}
            />
          ))}
        </ListGroup>
      ) : (
        <EmptyState
          icon={reviewOnly ? "Check" : "History"}
          title={
            reviewOnly ? m.sheets.stashes.done : m.sheets.recent.emptyTitle
          }
          message={reviewOnly ? "" : m.sheets.recent.empty}
        />
      )}

      {(reviewOnly
        ? pending.length < state.unhandledScanCount && hasMore
        : hasMore) && (
        <Button
          variant="secondary"
          label={loading ? m.app.working : m.sheets.recent.loadMore}
          disabled={loading}
          onClick={() => {
            setLoading(true);
            void engine
              .loadHistoryPage(PAGE_SIZE, state.history.length)
              .then((page) => setHasMore(page.length === PAGE_SIZE))
              .finally(() => setLoading(false));
          }}
        />
      )}

      {!initialReview && (
        <Button
          variant="secondary"
          icon="Plus"
          label={m.sheets.recent.addQr}
          onClick={() => sheets.openSheet({ kind: "add" })}
        />
      )}

      {pickingFor && (
        <PayeePickerSheet
          payees={state.payees}
          items={state.items}
          suggested={pickingFor.suggested}
          selectedPayeeId={pickingFor.selectedPayeeId}
          m={m}
          onSettle={(picked) => {
            const scanId = pickingFor.scanId;
            setPickingFor(undefined);
            if (picked) {
              saveScanToPayee(scanId, picked.id);
            }
          }}
        />
      )}
    </div>
  );
}
