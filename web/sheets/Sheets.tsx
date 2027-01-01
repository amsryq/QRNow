import { useEffect, useMemo, useState } from "react";
import { findSavedItemById, findSavedQrByPayload } from "../../src/features/library/queries";
import { inspectQrPayload } from "../../src/features/qr/metadata";
import {
  PAYEE_CATEGORIES,
  suggestedPayeeCategory,
} from "../../src/features/payees/categories";
import type { PayeeCategory } from "../../src/features/payees/categories";
import { payeeDisplayName } from "../../src/features/payees/model";
import {
  findMatchingPayeesFromIndex,
  indexSavedPayeeQrs,
} from "../../src/features/payees/matching";
import type { PayeeMatchCandidate, PayeeMatchIndex } from "../../src/features/payees/matching";
import { PROVIDERS, findProviderById } from "../../src/features/banks/catalog";
import type { Provider, ProviderId } from "../../src/features/banks/catalog";
import { donationQr } from "../../src/features/discover/listings";
import { isListingBookmarked } from "../../src/features/discover/bookmarks";
import { listingLocation } from "../../src/features/library/view";
import { isPayeePageSheet } from "../../src/app/navigation/sheetState";
import type { ActiveSheet, SheetController } from "../../src/app/navigation/sheetState";
import type { LibraryState } from "../../src/app/libraryEngine";
import type { AppMessages } from "../../src/i18n/messages";
import type { RecognizedQr } from "../../src/lib/duitnow";
import type {
  DirectoryListing,
  LibraryItem,
  Payee,
  SavedQr,
  ScanEvent,
} from "../../src/types/models";
import { engine } from "../platform";
import {
  AlertDialog,
  Avatar,
  BottomSheet,
  Button,
  ConnectedTabs,
  Dialog,
  EmptyState,
  FilterChip,
  Icon,
  ListGroup,
  ListRow,
  Spinner,
  SplitButton,
  StatusNotice,
  TextField,
} from "../ui/primitives";
import type { AnchoredMenuItem } from "../ui/primitives";
import { ProviderIcon, ProviderWordmark } from "../ui/ProviderBadge";
import {
  Camera,
  QrCardFrame,
  QrPreview,
  exportQrCard,
  useQrImage,
} from "../components/QrPreview";

type SharedCtx = {
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
  readonly sort: {
    readonly recent: boolean;
    readonly setRecent: (recent: boolean) => void;
  };
  readonly onPickPhoto: () => void;
  readonly onCameraRead: (raw: string) => void;
};

function resolveSheetHeader(
  sheet: ActiveSheet,
  history: ReadonlyArray<ScanEvent>,
  messages: AppMessages,
): { readonly title: string; readonly subtitle?: string } {
  switch (sheet.kind) {
    case "qr":
      return { title: messages.sheets.titles[sheet.view] };
    case "scan": {
      if (sheet.view === "save") {
        return { title: messages.sheets.payee.save };
      }
      if (sheet.view === "preview" || sheet.view === "info") {
        return { title: messages.sheets.titles[sheet.view] };
      }
      const event = history.find((item) => item.id === sheet.scanId);
      if (!event) {
        return { title: messages.sheets.titles.scan };
      }
      const { code } = inspectQrPayload(event.payload);
      const title =
        code?.verdict === "dynamic"
          ? messages.sheets.titles.temporary
          : code?.verdict === "fixed"
            ? messages.sheets.titles.fixed
            : event.status === "UNHANDLED"
              ? messages.sheets.titles.scan
              : messages.sheets.titles.scanned;
      return { title };
    }
    case "listingPreview":
      return {
        title:
          sheet.view === "info" ? messages.sheets.titles.info : "DuitNow QR",
        subtitle: sheet.listing.name,
      };
    case "listing":
      return {
        title: sheet.listing.name,
        subtitle:
          listingLocation(sheet.listing) || sheet.listing.institutionType,
      };
    case "payee":
      return { title: messages.sheets.payee.edit };
    case "scanner":
      return { title: messages.sheets.add.scanCamera };
    case "recent":
    case "stashes":
      return { title: messages.sheets.titles.recent };
    case "add":
    case "inbox":
    case "sort":
    case "howItWorks":
      return { title: messages.sheets.titles[sheet.kind] };
  }
}

export function AppSheetHost(ctx: SharedCtx & { readonly message: string }) {
  const { state, m, sheets, message } = ctx;
  if (!sheets.stack.length) {
    return null;
  }
  const payeeIndex = sheets.stack.findIndex(({ sheet }) =>
    isPayeePageSheet(sheet),
  );
  const visibleStart = payeeIndex >= 0 ? payeeIndex + 1 : 0;

  return (
    <>
      {sheets.stack.slice(visibleStart).map((entry, offset) => {
        const index = visibleStart + offset;
        const active = entry.sheet;
        const isTop = index === sheets.stack.length - 1;
        const header = resolveSheetHeader(active, state.history, m);
        const qr =
          active.kind === "qr" && active.view === "duplicate"
            ? state.items.find(
                (item) => item.id === active.qrId && item.kind === "qr",
              )
            : undefined;
        const favorite =
          qr &&
          (state.pendingFavoriteId === qr.id ? !qr.favorite : qr.favorite);
        const payload =
          qr?.kind === "qr"
            ? qr.payload
            : active.kind === "scan" &&
                (active.view === undefined || active.view === "review")
              ? state.history.find((event) => event.id === active.scanId)
                  ?.payload
              : undefined;
        const centerQr =
          !!payload && inspectQrPayload(payload).code?.verdict === "eligible";
        const isCompactScan =
          active.kind === "scan" &&
          centerQr &&
          Boolean(payload) &&
          !findSavedQrByPayload(state.items, payload ?? "");
        const parent = sheets.stack[index - 1]?.sheet;

        return (
          <BottomSheet
            key={entry.id}
            covered={!isTop}
            compactScan={isCompactScan}
            closing={entry.closing}
            closeLabel={m.sheets.close}
            title={isCompactScan ? m.sheets.payee.scanned : header.title}
            subtitle={
              isCompactScan
                ? parent?.kind === "recent" || parent?.kind === "stashes"
                  ? m.sheets.payee.fromRecent
                  : m.sheets.payee.unsaved
                : header.subtitle
            }
            headerAction={
              qr && (
                <button
                  type="button"
                  className={`sheet-fav-btn ${favorite ? "sheet-fav-active" : ""}`}
                  aria-label={
                    favorite
                      ? m.sheets.entry.removeFavorite
                      : m.sheets.entry.addFavorite
                  }
                  onClick={() => void engine.toggleFavorite(qr.id)}
                >
                  <Icon name={favorite ? "StarFilled" : "Star"} size={20} />
                </button>
              )
            }
            overlay={isTop ? <StatusNotice text={message} /> : undefined}
            onClose={() => sheets.dismiss(entry.id)}
            onDismiss={() => sheets.onDismiss(entry.id)}
          >
            <SheetBody
              {...ctx}
              sheet={active}
              parent={parent}
              closing={entry.closing}
            />
          </BottomSheet>
        );
      })}
    </>
  );
}

function SheetBody(
  ctx: SharedCtx & {
    readonly sheet: ActiveSheet;
    readonly parent?: ActiveSheet;
    readonly closing: boolean;
  },
) {
  const { sheet, parent, closing, m, sheets, sort, onPickPhoto, onCameraRead } =
    ctx;

  switch (sheet.kind) {
    case "scanner":
      return closing ? null : <Camera m={m} onRead={onCameraRead} />;
    case "add":
      return (
        <div className="sheet-stack">
          <Button
            variant="primary"
            icon="ScanLine"
            label={m.sheets.add.scanCamera}
            onClick={() => sheets.openSheet({ kind: "scanner" })}
          />
          <Button
            variant="secondary"
            icon="Image"
            label={m.sheets.add.choosePhoto}
            onClick={onPickPhoto}
          />
        </div>
      );
    case "sort":
      return (
        <ListGroup>
          {[
            { label: m.sheets.sort.newest, recent: false },
            { label: m.sheets.sort.recentlyUsed, recent: true },
          ].map((option) => (
            <ListRow
              key={option.label}
              label={option.label}
              selected={sort.recent === option.recent}
              onClick={() => {
                sort.setRecent(option.recent);
                sheets.close();
              }}
            />
          ))}
        </ListGroup>
      );
    case "recent":
      return <RecentScansSheet {...ctx} initialReview={false} />;
    case "stashes":
      return <RecentScansSheet {...ctx} initialReview={true} />;
    case "payee":
      return <PayeeEditorSheet {...ctx} payeeId={sheet.payeeId} />;
    case "qr":
      return (
        <QrDetailSheet
          {...ctx}
          qrId={sheet.qrId}
          view={sheet.view}
          fromDuplicate={
            parent?.kind === "qr" &&
            parent.qrId === sheet.qrId &&
            parent.view === "duplicate"
          }
        />
      );
    case "scan":
      return (
        <ScanReviewSheet
          {...ctx}
          scanId={sheet.scanId}
          view={sheet.view ?? "review"}
        />
      );
    case "listing":
      return <ListingSheet {...ctx} listing={sheet.listing} />;
    case "listingPreview":
      return (
        <ListingPreviewSheet
          {...ctx}
          payload={sheet.payload}
          fetchedAt={sheet.fetchedAt}
          view={sheet.view}
        />
      );
    default:
      return null;
  }
}

function PayeeCategoryField({
  value,
  onChange,
  m,
}: {
  readonly value: PayeeCategory;
  readonly onChange: (c: PayeeCategory) => void;
  readonly m: AppMessages;
}) {
  return (
    <div className="field-group">
      <div className="field-label">{m.sheets.payee.category}</div>
      <div className="chip-row">
        {PAYEE_CATEGORIES.map((category) => (
          <FilterChip
            key={category}
            testID={`payee-${category.toLowerCase()}`}
            label={m.sheets.editor[category]}
            selected={value === category}
            onPress={() => onChange(category)}
          />
        ))}
      </div>
    </div>
  );
}

function PayeeEditor({
  payee,
  scanId,
  manualName,
  initialCategory,
  m,
  sheets,
  tell,
}: {
  readonly payee?: Payee;
  readonly scanId?: number;
  readonly manualName: string;
  readonly initialCategory: PayeeCategory;
  readonly m: AppMessages;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
}) {
  const copy = m.sheets.payee;
  const [name, setName] = useState(
    payee ? payeeDisplayName(payee) : manualName,
  );
  const [category, setCategory] = useState<PayeeCategory>(
    payee ? payee.category : initialCategory,
  );

  async function save() {
    if (!name.trim()) {
      tell(copy.blankName);
      return;
    }
    if (scanId !== undefined) {
      const saved = await engine.saveScan(scanId, {
        name: name.trim(),
        category,
      });
      if (saved) {
        sheets.reviewQr(saved.qr.id);
      }
    } else if (payee) {
      const ok = await engine.renamePayee(
        payee.id,
        name.trim(),
        undefined,
        category,
      );
      if (ok) {
        sheets.back();
      }
    }
  }

  return (
    <div className="sheet-stack">
      <div className="editor-avatar-wrap">
        <Avatar name={name.trim() || manualName} size={72} radius={36} />
      </div>
      <div className="field-group">
        <div className="field-label">{copy.nameLabel}</div>
        <TextField
          accessibilityLabel={copy.nameLabel}
          value={name}
          placeholder={copy.nameLabel}
          onChangeText={setName}
        />
      </div>
      <PayeeCategoryField value={category} onChange={setCategory} m={m} />
      <div className="sheet-primary-action">
        <Button
          variant="primary"
          testID="save-payee"
          label={payee ? m.sheets.editor.saveChanges : copy.save}
          onClick={() => void save()}
        />
      </div>
    </div>
  );
}

function PayeeEditorSheet({
  payeeId,
  state,
  m,
  sheets,
  tell,
}: SharedCtx & { readonly payeeId: string }) {
  const payee = state.payees.find((p) => p.id === payeeId);
  if (!payee) {
    return <p className="muted-copy">{m.sheets.payee.empty}</p>;
  }
  return (
    <PayeeEditor
      key={`${payee.id}:${payee.manualName}`}
      payee={payee}
      manualName={payee.manualName}
      initialCategory={payee.category}
      m={m}
      sheets={sheets}
      tell={tell}
    />
  );
}

function QrInfoDetails({
  code,
  duplicate,
  m,
  dark,
}: {
  readonly code: RecognizedQr;
  readonly duplicate?: boolean;
  readonly m: AppMessages;
  readonly dark: boolean;
}) {
  const entry = m.sheets.entry;
  const providerInfo = findProviderById(code.providerId);
  return (
    <div className="sheet-stack">
      <div className="info-card">
        <div className="info-row">
          <div className="info-label">{entry.providerLabel}</div>
          <ProviderWordmark
            provider={providerInfo}
            height={24}
            maxWidth={184}
            dark={dark}
            fallbackLabel={m.library.unknownProvider}
          />
        </div>
        <div className="hairline" />
        <div className="info-row">
          <div className="info-label">{entry.acquirerIdLabel}</div>
          <div className="info-val">{code.acquirer}</div>
        </div>
        <div className="hairline" />
        <div className="info-row">
          <div className="info-label">{entry.nameInQr}</div>
          <div className="info-val">{code.qrName}</div>
        </div>
        {code.cityHint && (
          <>
            <div className="hairline" />
            <div className="info-row">
              <div className="info-label">{entry.cityLabel}</div>
              <div className="info-val">{code.cityHint}</div>
            </div>
          </>
        )}
        {code.category && (
          <>
            <div className="hairline" />
            <div className="info-row">
              <div className="info-label">{entry.categoryLabel}</div>
              <div className="info-val">
                {code.category === "0000"
                  ? entry.personalCategory
                  : entry.merchantCategory(code.category)}
              </div>
            </div>
          </>
        )}
        {code.reference && (
          <>
            <div className="hairline" />
            <div className="info-row">
              <div className="info-label">{entry.referenceValueLabel}</div>
              <div className="info-val">{code.reference}</div>
              <div className="info-hint">{entry.referenceLabel}</div>
            </div>
          </>
        )}
      </div>
      {duplicate && (
        <div className="banner banner-secondary">
          <Icon name="Info" size={16} />
          <span>{entry.duplicateNote}</span>
        </div>
      )}
      {code.sensitivePaths.length > 0 && (
        <div className="banner banner-error">
          <Icon name="Info" size={16} />
          <span>{entry.sensitiveWarning}</span>
        </div>
      )}
    </div>
  );
}

function BankPickerSheet({
  selectedProviderId,
  detectedProvider,
  m,
  onSettle,
}: {
  readonly selectedProviderId: string | undefined;
  readonly detectedProvider: Provider | null;
  readonly m: AppMessages;
  readonly onSettle: (
    result:
      | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
      | { readonly kind: "cancelled" },
  ) => void;
}) {
  const [query, setQuery] = useState("");
  const [closing, setClosing] = useState(false);
  const [pending, setPending] = useState<
    | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
    | { readonly kind: "cancelled" }
  >({ kind: "cancelled" });

  const pickersCopy = m.sheets.pickers;
  const editorCopy = m.sheets.editor;

  const options = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return [
        { kind: "detected" as const },
        ...PROVIDERS.map((provider) => ({
          kind: "provider" as const,
          provider,
        })),
      ];
    }
    return PROVIDERS.filter((provider) =>
      provider.name.toLowerCase().includes(normalized),
    ).map((provider) => ({ kind: "provider" as const, provider }));
  }, [query]);

  function closeWith(
    result:
      | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
      | { readonly kind: "cancelled" },
  ) {
    setPending(result);
    setClosing(true);
  }

  return (
    <BottomSheet
      title={pickersCopy.bankTitle}
      closeLabel={m.sheets.close}
      closing={closing}
      onClose={() => closeWith({ kind: "cancelled" })}
      onDismiss={() => onSettle(pending)}
      headerExtra={
        <div className="picker-header-extra">
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={pickersCopy.bankSearch}
            leading={<Icon name="Search" size={18} />}
            trailing={
              query.length > 0 ? (
                <button
                  type="button"
                  className="field-clear-btn"
                  aria-label={pickersCopy.contactClearSearch}
                  onClick={() => setQuery("")}
                >
                  <Icon name="X" size={18} />
                </button>
              ) : undefined
            }
          />
          <p className="field-hint">{editorCopy.bankHint}</p>
        </div>
      }
    >
      {options.length > 0 ? (
        <ListGroup>
          {options.map((item) => {
            if (item.kind === "detected") {
              const isSelected = selectedProviderId === undefined;
              return (
                <ListRow
                  key="detected"
                  selected={isSelected}
                  onClick={() =>
                    closeWith({ kind: "picked", providerId: undefined })
                  }
                >
                  <ProviderIcon provider={detectedProvider} size={38} />
                  <span className="picker-row-copy">
                    <span className="picker-row-title">
                      {editorCopy.detected}
                    </span>
                    {detectedProvider && (
                      <span className="picker-row-sub">
                        {detectedProvider.name}
                      </span>
                    )}
                  </span>
                  {isSelected && <Icon name="Check" size={20} />}
                </ListRow>
              );
            }
            const { provider } = item;
            const isSelected = selectedProviderId === provider.id;
            return (
              <ListRow
                key={provider.id}
                selected={isSelected}
                onClick={() =>
                  closeWith({
                    kind: "picked",
                    providerId:
                      provider.id === detectedProvider?.id
                        ? undefined
                        : provider.id,
                  })
                }
              >
                <ProviderIcon provider={provider} size={38} />
                <span className="picker-row-copy">
                  <span className="picker-row-title">{provider.name}</span>
                </span>
                {isSelected && <Icon name="Check" size={20} />}
              </ListRow>
            );
          })}
        </ListGroup>
      ) : (
        <div className="picker-empty">
          <Avatar
            icon="Search"
            size={56}
            radius={20}
            iconSize={26}
            tone="surface"
          />
          <p className="muted-copy">{pickersCopy.bankEmpty}</p>
          {query.trim().length > 0 && (
            <Button
              variant="secondary"
              label={pickersCopy.contactClearSearch}
              onClick={() => setQuery("")}
            />
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function PayeePickerSheet({
  payees,
  items,
  suggested = [],
  selectedPayeeId,
  m,
  onSettle,
}: {
  readonly payees: ReadonlyArray<Payee>;
  readonly items: ReadonlyArray<LibraryItem>;
  readonly suggested?: ReadonlyArray<PayeeMatchCandidate>;
  readonly selectedPayeeId?: string;
  readonly m: AppMessages;
  readonly onSettle: (payee: Payee | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [closing, setClosing] = useState(false);
  const [pending, setPending] = useState<Payee | null>(null);
  const pickersCopy = m.sheets.pickers;

  const entries = useMemo(() => {
    const suggestedById = new Map(
      suggested.map((candidate, index) => [
        candidate.payee.id,
        { candidate, rank: index },
      ]),
    );
    const qrMetaByPayee = new Map<
      string,
      { count: number; banks: Set<string>; qrNames: Array<string> }
    >();
    for (const item of items) {
      if (item.kind !== "qr") {
        continue;
      }
      let bucket = qrMetaByPayee.get(item.payeeId);
      if (!bucket) {
        bucket = { count: 0, banks: new Set(), qrNames: [] };
        qrMetaByPayee.set(item.payeeId, bucket);
      }
      bucket.count++;
      const { code, provider } = inspectQrPayload(
        item.payload,
        item.providerOverride,
      );
      if (provider) {
        bucket.banks.add(provider);
      }
      const qrName = code?.qrName.trim();
      if (qrName) {
        bucket.qrNames.push(qrName);
      }
    }

    return payees
      .flatMap((payee) => {
        const meta = qrMetaByPayee.get(payee.id);
        if (!meta) {
          return [];
        }
        const displayName = payeeDisplayName(payee);
        const banks = [...meta.banks];
        const suggestion = suggestedById.get(payee.id);
        const searchText = [
          displayName,
          payee.cachedName,
          payee.manualName,
          ...banks,
          ...meta.qrNames,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return [
          {
            payee,
            displayName,
            count: meta.count,
            banks,
            matchedQrName: suggestion?.candidate.matchedQrName,
            searchText,
            rank: suggestion?.rank ?? Number.POSITIVE_INFINITY,
          },
        ];
      })
      .sort(
        (left, right) =>
          left.rank - right.rank ||
          left.displayName.localeCompare(right.displayName),
      );
  }, [items, payees, suggested]);

  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return entries;
    }
    return entries.filter((entry) =>
      words.every((word) => entry.searchText.includes(word)),
    );
  }, [entries, query]);

  return (
    <BottomSheet
      title={pickersCopy.payeeTitle}
      closeLabel={m.sheets.close}
      closing={closing}
      onClose={() => {
        setPending(null);
        setClosing(true);
      }}
      onDismiss={() => onSettle(pending)}
      headerExtra={
        <div className="picker-header-extra">
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={pickersCopy.payeeSearch}
            leading={<Icon name="Search" size={18} />}
            trailing={
              query.length > 0 ? (
                <button
                  type="button"
                  className="field-clear-btn"
                  aria-label={pickersCopy.contactClearSearch}
                  onClick={() => setQuery("")}
                >
                  <Icon name="X" size={18} />
                </button>
              ) : undefined
            }
          />
        </div>
      }
    >
      {filtered.length > 0 ? (
        <ListGroup>
          {filtered.map((entry) => {
            const isSelected = selectedPayeeId === entry.payee.id;
            const detail = entry.matchedQrName
              ? m.sheets.payee.matchedQr(entry.matchedQrName)
              : [
                  entry.banks.slice(0, 2).join(", "),
                  m.library.qrCount(entry.count),
                ]
                  .filter(Boolean)
                  .join(" · ");
            return (
              <ListRow
                key={entry.payee.id}
                selected={isSelected}
                onClick={() => {
                  setPending(entry.payee);
                  setClosing(true);
                }}
              >
                <Avatar name={entry.displayName} size={40} />
                <span className="picker-row-copy">
                  <span className="picker-row-title">{entry.displayName}</span>
                  {detail && <span className="picker-row-sub">{detail}</span>}
                </span>
                {isSelected && <Icon name="Check" size={20} />}
              </ListRow>
            );
          })}
        </ListGroup>
      ) : (
        <div className="picker-empty">
          <Avatar
            icon="Search"
            size={56}
            radius={20}
            iconSize={26}
            tone="surface"
          />
          <p className="muted-copy">{pickersCopy.payeeEmpty}</p>
          {query.trim().length > 0 && (
            <Button
              variant="secondary"
              label={pickersCopy.contactClearSearch}
              onClick={() => setQuery("")}
            />
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function QrEditor({
  qr,
  m,
  dark,
  sheets,
}: {
  readonly qr: SavedQr;
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly sheets: SheetController;
}) {
  const { code, providerInfo } = inspectQrPayload(qr.payload);
  const [showHint, setShowHint] = useState(false);
  const [qrName, setQrName] = useState(qr.qrNameOverride ?? "");
  const [bank, setBank] = useState(qr.providerOverride);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const selected = findProviderById(bank) ?? providerInfo;

  return (
    <div className="sheet-stack">
      <div className="field-group">
        <div className="field-label">{m.sheets.editor.bank}</div>
        <button
          type="button"
          className="bank-picker-trigger"
          onClick={() => setBankPickerOpen(true)}
        >
          <ProviderWordmark
            provider={selected}
            height={22}
            maxWidth={180}
            dark={dark}
            fallbackLabel={m.library.unknownProvider}
          />
          <Icon name="ChevronRight" size={18} className="muted-icon" />
        </button>
        {bank && <p className="field-hint">{m.sheets.editor.bankHint}</p>}
      </div>

      <div className="field-group">
        <div className="field-label-row">
          <span className="field-label">{m.sheets.editor.qrName}</span>
          <button
            type="button"
            className="field-info-btn"
            aria-label={m.sheets.editor.qrNameInfo}
            onClick={() => setShowHint(true)}
          >
            <Icon name="Info" size={18} />
          </button>
        </div>
        <TextField
          bordered
          accessibilityLabel={m.sheets.editor.qrName}
          value={qrName}
          placeholder={code?.qrName}
          onChangeText={setQrName}
        />
      </div>

      <div className="sheet-primary-action">
        <Button
          variant="primary"
          label={m.sheets.editor.saveChanges}
          onClick={() => {
            const displayName = qrName.trim();
            void engine
              .saveQr({
                existingQrId: qr.id,
                payload: qr.payload,
                qrType: qr.qrType,
                providerOverride: bank,
                qrNameOverride:
                  displayName && displayName !== code?.qrName.trim()
                    ? displayName
                    : undefined,
                name: code?.qrName ?? "",
                payeeId: qr.payeeId,
              })
              .then((saved) => {
                if (saved) {
                  sheets.back();
                }
              });
          }}
        />
      </div>

      {showHint && (
        <Dialog
          title={m.sheets.editor.qrName}
          onDismiss={() => setShowHint(false)}
          m={m}
        >
          <p className="dialog-text muted">{m.sheets.editor.qrNameHint}</p>
        </Dialog>
      )}

      {bankPickerOpen && (
        <BankPickerSheet
          selectedProviderId={bank}
          detectedProvider={providerInfo}
          m={m}
          onSettle={(result) => {
            setBankPickerOpen(false);
            if (result.kind === "picked") {
              setBank(result.providerId);
            }
          }}
        />
      )}
    </div>
  );
}

function MoveQr({
  qr,
  state,
  m,
  sheets,
  tell,
}: {
  readonly qr: SavedQr;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
}) {
  const [target, setTarget] = useState<string | null>();
  const [name, setName] = useState("");
  const owner = state.payees.find((p) => p.id === qr.payeeId);
  const selected = state.payees.find((p) => p.id === target);
  const { code, providerInfo } = inspectQrPayload(
    qr.payload,
    qr.providerOverride,
  );
  const [category, setCategory] = useState<PayeeCategory>(
    suggestedPayeeCategory(code?.category),
  );

  const counts = new Map<string, number>();
  for (const item of state.items) {
    if (item.kind === "qr") {
      counts.set(item.payeeId, (counts.get(item.payeeId) ?? 0) + 1);
    }
  }

  const summarySubtitle = [owner && payeeDisplayName(owner), providerInfo?.name]
    .filter(Boolean)
    .join(" · ");

  async function move() {
    if (target !== null && !selected) {
      return;
    }
    if (!selected && !name.trim()) {
      tell(m.sheets.payee.blankName);
      return;
    }
    const saved = await engine.saveQr({
      existingQrId: qr.id,
      payload: qr.payload,
      qrType: qr.qrType,
      category,
      providerOverride: qr.providerOverride,
      qrNameOverride: qr.qrNameOverride,
      payeeId: selected?.id,
      name: selected ? payeeDisplayName(selected) : name.trim(),
    });
    if (saved) {
      sheets.back();
    }
  }

  return (
    <div className="sheet-stack">
      <div className="move-summary-card">
        <ProviderIcon provider={providerInfo} size={40} />
        <div className="move-summary-copy">
          <div className="move-summary-title">
            {qr.qrNameOverride || code?.qrName || m.library.unavailableQr}
          </div>
          {summarySubtitle && (
            <div className="move-summary-sub">{summarySubtitle}</div>
          )}
        </div>
      </div>

      <div className="field-label">{m.sheets.payee.destination}</div>
      <ListGroup>
        <ListRow
          icon="Plus"
          label={m.sheets.payee.create}
          selected={target === null}
          onClick={() => setTarget(target === null ? undefined : null)}
        />
        {target !== null &&
          state.payees
            .filter((p) => p.id !== qr.payeeId && counts.has(p.id))
            .map((p) => {
              const count = counts.get(p.id) ?? 0;
              return (
                <ListRow
                  key={p.id}
                  selected={target === p.id}
                  onClick={() => setTarget(p.id)}
                  label={[
                    payeeDisplayName(p),
                    m.library.qrCount(count),
                  ].join(" · ")}
                />
              );
            })}
      </ListGroup>

      {target === null && (
        <>
          <TextField
            accessibilityLabel={m.sheets.payee.nameLabel}
            placeholder={m.sheets.payee.nameLabel}
            value={name}
            onChangeText={setName}
          />
          <PayeeCategoryField value={category} onChange={setCategory} m={m} />
        </>
      )}

      {target !== undefined && (
        <div className="sheet-primary-action">
          <Button
            variant="primary"
            label={m.sheets.titles.move}
            onClick={() => void move()}
          />
        </div>
      )}
    </div>
  );
}

function QrDetailSheet(
  ctx: SharedCtx & {
    readonly qrId: string;
    readonly view: "details" | "duplicate" | "edit" | "move" | "preview" | "info";
    readonly fromDuplicate: boolean;
  },
) {
  const { qrId, view, fromDuplicate, state, m, dark, sheets, tell } = ctx;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const item = findSavedItemById(state.items, qrId);
  if (!item || item.kind !== "qr") {
    return <p className="muted-copy">{m.sheets.entry.qrUnavailable}</p>;
  }
  const payee = state.payees.find((p) => p.id === item.payeeId);
  const name = payee && payeeDisplayName(payee);
  const multiple = state.items.some(
    (other) =>
      other.kind === "qr" &&
      other.payeeId === item.payeeId &&
      other.id !== item.id,
  );
  const { code, providerInfo } = inspectQrPayload(
    item.payload,
    item.providerOverride,
  );
  if (!code) {
    return <p className="muted-copy">{m.sheets.entry.qrUnavailable}</p>;
  }
  const previewName =
    item.qrNameOverride?.trim() ||
    code.qrName.trim() ||
    m.sheets.recent.unknown;

  if (view === "info") {
    return (
      <QrInfoDetails
        code={code}
        duplicate={fromDuplicate}
        m={m}
        dark={dark}
      />
    );
  }
  if (view === "move") {
    return <MoveQr qr={item} state={state} m={m} sheets={sheets} tell={tell} />;
  }
  if (view === "edit") {
    return <QrEditor qr={item} m={m} dark={dark} sheets={sheets} />;
  }
  if (view === "preview") {
    return (
      <div className="sheet-stack">
        <QrPreview
          full
          name={previewName}
          provider={providerInfo}
          raw={code.raw}
          m={m}
          tell={tell}
          onExport={() => void engine.recordQrExport(item.id)}
        />
      </div>
    );
  }

  // Duplicate QR sheet
  const canShare = typeof navigator.share === "function";
  return (
    <div className="sheet-stack">
      <div className="embedded-qr-shell">
        <QrPreview
          name={previewName}
          raw={code.raw}
          provider={providerInfo}
          m={m}
          tell={tell}
          onExpand={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "preview" })
          }
        />
        <div className="embedded-export-bar">
          <Button
            variant={canShare ? "secondary" : "primary"}
            icon="Download"
            label={m.sheets.preview.saveImage}
            grow
            onClick={() =>
              void exportQrCard({
                mode: "save",
                raw: code.raw,
                name: previewName,
                provider: providerInfo,
                m,
                tell,
                onExport: () => void engine.recordQrExport(item.id),
              })
            }
          />
          {canShare && (
            <Button
              variant="primary"
              icon="Share2"
              label={m.sheets.preview.share}
              grow
              onClick={() =>
                void exportQrCard({
                  mode: "share",
                  raw: code.raw,
                  name: previewName,
                  provider: providerInfo,
                  m,
                  tell,
                  onExport: () => void engine.recordQrExport(item.id),
                })
              }
            />
          )}
        </div>
      </div>

      {name && (
        <ListGroup>
          <ListRow
            testID="edit-payee"
            onClick={() =>
              sheets.openSheet({
                kind: "payee",
                payeeId: item.payeeId,
                editing: true,
              })
            }
          >
            <Avatar name={name} size={42} />
            <span className="picker-row-copy">
              <span className="picker-row-title">{name}</span>
              <span className="picker-row-sub">{m.sheets.titles.payee}</span>
            </span>
            <span className="circle-edit-badge">
              <Icon name="Pencil" size={16} />
            </span>
          </ListRow>
          {multiple && (
            <ListRow
              label={m.sheets.payee.another}
              chevron
              onClick={() =>
                sheets.openSheet({ kind: "payee", payeeId: item.payeeId })
              }
            />
          )}
        </ListGroup>
      )}

      <ListGroup>
        <ListRow
          icon="Pencil"
          chevron
          label={m.sheets.entry.editDetails}
          onClick={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "edit" })
          }
        />
        <ListRow
          icon="ArrowRightLeft"
          chevron
          label={m.sheets.payee.move}
          onClick={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "move" })
          }
        />
        <ListRow
          icon="Share2"
          chevron
          label={m.sheets.entry.shareQr}
          onClick={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "preview" })
          }
        />
        <ListRow
          icon="Info"
          chevron
          label={m.sheets.entry.qrInfo}
          onClick={() =>
            sheets.openSheet({ kind: "qr", qrId: item.id, view: "info" })
          }
        />
      </ListGroup>

      <ListGroup>
        <ListRow
          testID="open-delete-qr"
          variant="destructive"
          icon="Trash2"
          label={m.sheets.entry.deleteConfirm}
          onClick={() => setConfirmDelete(true)}
        />
      </ListGroup>

      {confirmDelete && (
        <AlertDialog
          title={m.sheets.entry.deleteConfirm}
          destructive
          icon="Trash2"
          confirmLabel={m.sheets.entry.deleteConfirm}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            void engine.removeItem(item.id).then((ok) => {
              if (ok) {
                sheets.close();
              }
            });
          }}
          m={m}
        >
          <p className="dialog-text">
            {m.sheets.entry.deletePrompt(previewName)}
          </p>
        </AlertDialog>
      )}
    </div>
  );
}

function ScanReviewSheet(
  ctx: SharedCtx & {
    readonly scanId: number;
    readonly view: "review" | "preview" | "info" | "save";
  },
) {
  const { scanId, view, state, m, dark, sheets, tell } = ctx;
  const [payeePickerOpen, setPayeePickerOpen] = useState(false);
  const copy = m.sheets.payee;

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
    const autoMatchName = autoMatch
      ? payeeDisplayName(autoMatch.payee)
      : undefined;
    const autoInlineLabel = autoMatchName
      ? copy.addToPayee(autoMatchName)
      : undefined;

    const primaryAction =
      autoMatch && autoMatchName && autoInlineLabel
        ? !m.isMalay && autoInlineLabel.length <= 16
          ? {
              icon: "Plus" as const,
              label: autoInlineLabel,
              testID: "save-scan-primary",
              on: () => saveToPayee(autoMatch.payee.id),
            }
          : autoInlineLabel.length <= 19
            ? {
                label: autoInlineLabel,
                testID: "save-scan-primary",
                on: () => saveToPayee(autoMatch.payee.id),
              }
            : {
                eyebrow: copy.addToPrefix,
                label: autoMatchName,
                testID: "save-scan-primary",
                on: () => saveToPayee(autoMatch.payee.id),
              }
        : {
            icon: "Check" as const,
            label: copy.save,
            testID: "save-scan-primary",
            on: saveToNew,
          };

    const possibleMatches =
      owner || autoMatch ? [] : match.candidates.slice(0, 2);
    const menuItems: Array<AnchoredMenuItem> = [];
    if (autoMatch) {
      menuItems.push({
        key: "save-new",
        label: copy.saveAsNew,
        icon: "Plus",
        testID: "save-scan-new",
        on: saveToNew,
      });
      if (activePayeeCount > 1) {
        menuItems.push({
          key: "choose-other",
          label: copy.chooseAnotherPayee,
          icon: "ArrowRightLeft",
          testID: "save-scan-existing",
          on: () => setPayeePickerOpen(true),
        });
      }
    } else {
      for (const candidate of possibleMatches) {
        menuItems.push({
          key: `match:${candidate.payee.id}`,
          label: copy.addToPayee(payeeDisplayName(candidate.payee)),
          icon: "Plus",
          variant: "accent",
          on: () => saveToPayee(candidate.payee.id),
        });
      }
      if (activePayeeCount > possibleMatches.length) {
        menuItems.push({
          key: "choose-existing",
          label: copy.addToExisting,
          icon: "ArrowRightLeft",
          testID: "save-scan-existing",
          on: () => setPayeePickerOpen(true),
        });
      }
    }
    menuItems.push({
      key: "edit-first",
      label: copy.editBeforeSaving,
      icon: "Pencil",
      testID: "save-scan-edit",
      on: () => sheets.openSheet({ kind: "scan", scanId: event.id, view: "save" }),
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
          <button
            type="button"
            className="btn-outlined"
            onClick={onDismiss ?? sheets.back}
          >
            {copy.dismiss}
          </button>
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

  // Restricted (fixed / dynamic) or already-saved scan review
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
                <div className="info-label">{m.sheets.entry.referenceLabel}</div>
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

const PAGE_SIZE = 100;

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
  const possibleMatches = autoMatch ? [] : match.candidates.slice(0, 2);
  const actionLabelTitle =
    qrName ?? providerInfo?.name ?? m.sheets.recent.unknown;
  const meta = [
    m.format.timestamp(event.timestamp, compactTime),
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
    menuItems.push({
      key: "edit-first",
      label: payeeCopy.editBeforeSaving,
      icon: "Pencil",
      on: onEditBeforeSaving,
    });
  }
  menuItems.push({
    key: "dismiss",
    label: m.sheets.recent.dismiss,
    icon: "X",
    on: onDismiss,
  });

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

function RecentScansSheet({
  initialReview,
  state,
  m,
  dark,
  sheets,
}: SharedCtx & { readonly initialReview: boolean }) {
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
  const activePayeeCount = useMemo(() => {
    const ids = new Set<string>();
    for (const item of state.items) {
      if (item.kind === "qr") {
        ids.add(item.payeeId);
      }
    }
    return state.payees.filter((p) => ids.has(p.id)).length;
  }, [state.items, state.payees]);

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
                sheets.openSheet({ kind: "scan", scanId: event.id, view: "save" })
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

function RecipientNotice({ m }: { readonly m: AppMessages }) {
  return (
    <div className="banner banner-secondary">
      <Icon name="Info" size={16} />
      <span>{m.sheets.entry.confirmRecipient}</span>
    </div>
  );
}

function ScanOnlyCard({
  code,
  m,
}: {
  readonly code: NonNullable<ReturnType<typeof donationQr>>;
  readonly m: AppMessages;
}) {
  const copy = m.sheets.entry;
  const qrSrc = useQrImage(code.raw, true);
  const wallet = code.verdict === "scan" ? code.wallet : undefined;
  const provider = findProviderById(wallet);
  const title = code.verdict === "scan" ? code.provider : "DuitNow QR";
  const temporary =
    code.verdict === "dynamic" || (code.verdict === "scan" && code.dynamic);

  return (
    <>
      <RecipientNotice m={m} />
      {typeof code.amountSen === "number" && (
        <div className="restricted-amount">
          {m.format.amountFromSen(code.amountSen)}
        </div>
      )}
      {qrSrc === "failed" ? (
        <p className="muted-copy">{copy.sourceOnly}</p>
      ) : (
        <div
          className="scan-only-card"
          style={{
            padding: provider ? 9 : 0,
            backgroundColor: provider?.brandColor ?? "#FFFFFF",
          }}
        >
          <div
            className="scan-only-panel"
            style={{ borderRadius: provider ? 13 : 20 }}
          >
            {provider ? (
              <ProviderWordmark
                provider={provider}
                height={wallet === "boost" ? 42 : 62}
                maxWidth={154}
                onLightSurface
              />
            ) : (
              <div className="scan-only-title">{title}</div>
            )}
            <div className="scan-only-qr">
              {qrSrc ? (
                <img src={qrSrc} alt={title} draggable={false} />
              ) : (
                <Spinner />
              )}
            </div>
            {code.verdict !== "scan" && (
              <div className="scan-only-name">{code.qrName}</div>
            )}
          </div>
          {provider && (
            <div className="scan-only-footer">{copy.scanWallet(title)}</div>
          )}
        </div>
      )}
      {qrSrc !== "failed" && !wallet && (
        <p className="muted-copy">
          {temporary ? copy.temporaryDonation : copy.scanOnly}
        </p>
      )}
    </>
  );
}

function ListingSheet({
  listing,
  state,
  m,
  sheets,
  tell,
}: SharedCtx & { readonly listing: DirectoryListing }) {
  const bookmarked = isListingBookmarked(state.items, listing.id);
  const copy = m.sheets.entry;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    | {
        readonly changed: boolean;
        readonly code: ReturnType<typeof donationQr>;
        readonly fetchedAt: number;
      }
    | "error"
    | "limited"
  >();

  useEffect(() => {
    let job: AbortController | undefined;
    let timer: number;
    let active = true;

    function refresh() {
      job?.abort();
      window.clearTimeout(timer);
      setResult(undefined);
      if (document.hidden) {
        return;
      }
      const controller = new AbortController();
      job = controller;
      timer = window.setTimeout(() => controller.abort(), 10_000);
      engine
        .resolveListing(listing, controller.signal)
        .then((raw) => {
          if (!active) {
            return;
          }
          if (controller.signal.aborted) {
            setResult("error");
            return;
          }
          setResult({
            changed: typeof raw === "object" && raw !== null,
            code: typeof raw === "string" ? donationQr(raw) : null,
            fetchedAt: Date.now(),
          });
        })
        .catch((error: unknown) => {
          if (active) {
            setResult(
              error instanceof Error && error.message === "directory_rate_limit"
                ? "limited"
                : "error",
            );
          }
        })
        .finally(() => window.clearTimeout(timer));
    }

    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      job?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attempt, listing]);

  const details = typeof result === "object" ? result : undefined;
  function openDetails(view: "preview" | "info") {
    if (details?.code) {
      sheets.openSheet({
        kind: "listingPreview",
        view,
        payload: details.code.raw,
        fetchedAt: details.fetchedAt,
        listing,
      });
    }
  }

  return (
    <div className="sheet-stack">
      {!result ? (
        <div className="listing-loading-card">
          <Spinner />
          <span className="muted-copy">{copy.fetching}</span>
        </div>
      ) : typeof result === "string" ? (
        <div className="sheet-stack-tight">
          <div className="banner banner-error">
            <Icon name="Info" size={16} />
            <span>
              {result === "limited"
                ? copy.rateLimit
                : m.app.directoryUnavailable}
            </span>
          </div>
          <Button
            variant="secondary"
            label={m.sheets.pickers.retry}
            onClick={() => {
              setResult(undefined);
              setAttempt((v) => v + 1);
            }}
          />
        </div>
      ) : result.code && result.code.verdict !== "eligible" ? (
        <ScanOnlyCard code={result.code} m={m} />
      ) : result.code ? (
        <>
          <RecipientNotice m={m} />
          <div className="embedded-qr-shell publicqr">
            <QrPreview
              name={result.code.qrName.trim()}
              raw={result.code.raw}
              provider={findProviderById(result.code.providerId)}
              allowExport={false}
              m={m}
              tell={tell}
              onExpand={() => openDetails("preview")}
            />
          </div>
          <ListGroup>
            <ListRow
              icon="Info"
              label={copy.qrInfo}
              chevron
              onClick={() => openDetails("info")}
            />
          </ListGroup>
        </>
      ) : (
        <>
          {result.changed && <p className="muted-copy">{copy.changed}</p>}
          <Button
            variant="primary"
            label={copy.openListing}
            onClick={() => void engine.openListingUrl(listing.url)}
          />
        </>
      )}

      <ListGroup>
        <ListRow
          icon="Bookmark"
          label={copy.bookmarkListing}
          checked={bookmarked}
          onClick={() => {
            if (bookmarked) {
              void engine.removeItem(listing.id);
            } else {
              void engine.bookmarkListing(listing);
            }
          }}
        />
        <ListRow
          icon="Share2"
          label={copy.shareListing}
          onClick={() =>
            void engine
              .shareListing(listing.url)
              .catch(() => tell(copy.shareListingFailed))
          }
        />
        {(!details || details.code) && (
          <ListRow
            chevron
            label={copy.openListing}
            onClick={() => void engine.openListingUrl(listing.url)}
          />
        )}
      </ListGroup>
    </div>
  );
}

function ListingPreviewSheet({
  payload,
  fetchedAt,
  view,
  m,
  dark,
  tell,
}: SharedCtx & {
  readonly payload: string;
  readonly fetchedAt: number;
  readonly view: "preview" | "info";
}) {
  const code = donationQr(payload);
  if (!code || code.verdict !== "eligible") {
    return <p className="muted-copy">{m.sheets.entry.sourceOnly}</p>;
  }
  if (view === "info") {
    return (
      <div className="sheet-stack">
        <QrInfoDetails code={code} m={m} dark={dark} />
        <p className="field-hint">
          {`sedekah.je · ${m.sheets.entry.fetched} ${m.format.time(fetchedAt)}`}
        </p>
      </div>
    );
  }
  return (
    <div className="sheet-stack">
      <RecipientNotice m={m} />
      <QrPreview
        full
        allowExport={false}
        name={code.qrName.trim()}
        provider={findProviderById(code.providerId)}
        raw={code.raw}
        m={m}
        tell={tell}
      />
    </div>
  );
}
