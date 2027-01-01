import { useState } from "react";
import { findSavedItemById } from "../../src/features/library/queries";
import { inspectQrPayload } from "../../src/features/qr/metadata";
import {
  PAYEE_CATEGORIES,
  suggestedPayeeCategory,
} from "../../src/features/payees/categories";
import type { PayeeCategory } from "../../src/features/payees/categories";
import { payeeDisplayName } from "../../src/features/payees/model";
import { findProviderById } from "../../src/features/banks/catalog";
import type { LibraryState } from "../../src/app/libraryEngine";
import type {
  QrSheetView,
  SheetController,
} from "../../src/app/navigation/sheetState";
import type { AppMessages } from "../../src/i18n/messages";
import type { RecognizedQr } from "../../src/lib/duitnow";
import type { Payee, SavedQr } from "../../src/types/models";
import { engine } from "../platform";
import {
  Avatar,
  Button,
  Dialog,
  FilterChip,
  Icon,
  ListGroup,
  ListRow,
  TextField,
} from "../ui/primitives";
import { ProviderIcon, ProviderWordmark } from "../ui/ProviderBadge";
import { QrExportActions, QrPreview } from "../components/QrPreview";
import { DeleteQrDialog } from "./DeleteQrDialog";
import { BankPickerSheet } from "./Pickers";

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

export function PayeeEditor({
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

export function PayeeEditorSheet({
  payeeId,
  state,
  m,
  sheets,
  tell,
}: {
  readonly payeeId: string;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
}) {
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

export function QrInfoDetails({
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
            className="icon-btn icon-btn-sm muted-icon"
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
        <div className="row-copy">
          <div className="row-title-strong">
            {qr.qrNameOverride || code?.qrName || m.library.unavailableQr}
          </div>
          {summarySubtitle && <div className="row-sub">{summarySubtitle}</div>}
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
                  label={[payeeDisplayName(p), m.library.qrCount(count)].join(
                    " · ",
                  )}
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

export function QrDetailSheet({
  qrId,
  view,
  fromDuplicate,
  state,
  m,
  dark,
  sheets,
  tell,
}: {
  readonly qrId: string;
  readonly view: QrSheetView;
  readonly fromDuplicate: boolean;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
}) {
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
      <QrInfoDetails code={code} duplicate={fromDuplicate} m={m} dark={dark} />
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
        <QrExportActions
          className="embedded-export-bar"
          raw={code.raw}
          name={previewName}
          provider={providerInfo}
          m={m}
          tell={tell}
          onExport={() => void engine.recordQrExport(item.id)}
        />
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
            <span className="row-copy">
              <span className="row-title">{name}</span>
              <span className="row-sub">{m.sheets.titles.payee}</span>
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
        <DeleteQrDialog
          qrId={item.id}
          state={state}
          m={m}
          onDismiss={() => setConfirmDelete(false)}
          onRemoved={sheets.close}
        />
      )}
    </div>
  );
}
