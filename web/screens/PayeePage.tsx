import { useEffect, useRef, useState } from "react";
import { payeeDisplayName } from "../../src/features/payees/model";
import { presentPayeeCodes } from "../../src/features/payees/view";
import type { LibraryState } from "../../src/app/libraryEngine";
import type {
  ActiveSheet,
  SheetEntry,
} from "../../src/app/navigation/sheetState";
import type { AppMessages } from "../../src/i18n/messages";
import type { SavedQr } from "../../src/types/models";
import { engine } from "../platform";
import {
  AlertDialog,
  AnchoredMenu,
  Avatar,
  Dialog,
  Icon,
  ListGroup,
  ListRow,
} from "../ui/primitives";
import type { IconName, MenuAnchor } from "../ui/primitives";
import { QrDeck, QrExportActions, useDeck } from "../components/QrPreview";
import { DeleteQrDialog } from "../sheets/DeleteQrDialog";

export function PayeePage({
  entry,
  state,
  m,
  tell,
  onBack,
  onCloseAll,
  openSheet,
}: {
  readonly entry: SheetEntry;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly tell: (msg: string) => void;
  readonly onBack: () => void;
  readonly onCloseAll: () => void;
  readonly openSheet: (sheet: ActiveSheet) => void;
}) {
  const copy = m.sheets.payee;
  const sheet = entry.sheet;
  const requested = sheet.kind === "qr" ? sheet.qrId : undefined;
  const savedNow = sheet.kind === "qr" && Boolean(sheet.justSaved);
  const source = state.items.find((item) => item.id === requested);
  const owner =
    sheet.kind === "payee"
      ? sheet.payeeId
      : source?.kind === "qr"
        ? source.payeeId
        : undefined;
  const payee = state.payees.find((p) => p.id === owner);
  const items = state.items
    .filter(
      (item): item is SavedQr => item.kind === "qr" && item.payeeId === owner,
    )
    .sort((a, b) => a.position - b.position);

  const [choice, setChoice] = useState(requested);
  const index = Math.max(
    0,
    items.findIndex((q) => q.id === choice),
  );
  const qr = items[index];
  const motion = useDeck(
    index,
    items.length,
    (i) => setChoice(items[i]?.id),
    !savedNow && !entry.closing,
  );

  const [menu, setMenu] = useState<MenuAnchor>();
  const [deleting, setDeleting] = useState<"payee" | "qr">();
  const [raised, setRaised] = useState(false);
  const [justSaved, setJustSaved] = useState(savedNow);
  const [compatOpen, setCompatOpen] = useState(false);
  const [refOpen, setRefOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const name = payee ? payeeDisplayName(payee) : copy.empty;

  useEffect(() => {
    if (!savedNow || !justSaved) {
      return;
    }
    const toast = window.setTimeout(() => tell(copy.savedName(name)), 350);
    const expire = window.setTimeout(() => setJustSaved(false), 60_000);
    return () => {
      window.clearTimeout(toast);
      window.clearTimeout(expire);
    };
  }, [name, savedNow, justSaved, tell, copy]);

  const editPayee = () =>
    payee && openSheet({ kind: "payee", payeeId: payee.id, editing: true });
  const addQr = () => openSheet({ kind: "add", payeeId: owner });

  const { labels, code, providerInfo, qrLabel } = presentPayeeCodes(
    items,
    index,
    m,
  );
  const favorite =
    qr && (state.pendingFavoriteId === qr.id ? !qr.favorite : qr.favorite);

  const actions: ReadonlyArray<
    readonly [IconName, string, "edit" | "move" | "preview" | "info"]
  > = [
    ["Pencil", copy.editDetails, "edit"],
    ["ArrowRightLeft", copy.moveQr, "move"],
    ["Share2", m.sheets.entry.shareQr, "preview"],
    ["Info", m.sheets.entry.qrInfo, "info"],
  ];

  const qrSubtitle = qr
    ? [
        code?.qrName,
        qr.lastUsedAt
          ? copy.used(m.format.timestamp(qr.lastUsedAt, true))
          : justSaved && qr.id === requested
            ? copy.justSaved
            : copy.never,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <div className="screen payee-screen">
      <div className={`top-app-bar ${raised ? "top-app-bar-raised" : ""}`}>
        <button
          type="button"
          className="icon-btn icon-btn-lg"
          aria-label={m.settings.back}
          onClick={onBack}
        >
          <Icon name="ArrowLeft" size={22} />
        </button>
        <div
          className={`top-bar-title ${raised ? "top-bar-title-visible" : ""}`}
        >
          {name}
        </div>
        {payee && (
          <button
            ref={menuBtnRef}
            type="button"
            className="icon-btn icon-btn-lg"
            aria-label={copy.options}
            onClick={() => {
              const rect = menuBtnRef.current?.getBoundingClientRect();
              if (rect) {
                setMenu({
                  x: rect.left,
                  y: rect.top,
                  width: rect.width,
                  height: rect.height,
                });
              }
            }}
          >
            <Icon name="EllipsisVertical" size={20} />
          </button>
        )}
      </div>

      <div
        className="payee-scroll"
        onScroll={(e) => setRaised(e.currentTarget.scrollTop > 70)}
      >
        <div className="payee-hero">
          <Avatar name={name} size={60} />
          <div className="row-copy payee-hero-copy">
            <h1 className="payee-hero-name">{name}</h1>
            <div className="payee-hero-meta">
              {items[0] && (
                <span className="payee-category-badge">
                  {m.sheets.editor[items[0].qrType]}
                </span>
              )}
              <span className="row-sub">{m.library.qrCount(items.length)}</span>
            </div>
          </div>
          {payee && (
            <button
              type="button"
              className="payee-edit-pill"
              data-testid="edit-payee"
              aria-label={copy.edit}
              onClick={editPayee}
            >
              <Icon name="Pencil" size={16} />
              <span>{copy.editShort}</span>
            </button>
          )}
        </div>

        {qr && (
          <div className="payee-deck-section">
            <div className="payee-deck-surface" aria-hidden="true" />
            <QrDeck
              items={items}
              index={index}
              motion={motion}
              m={m}
              tell={tell}
              onExpand={(qrId) =>
                openSheet({ kind: "qr", qrId, view: "preview" })
              }
            />

            <div className="payee-body">
              <div className="payee-selector-row">
                {items.length > 1 ? (
                  items.map((item, i) => (
                    <button
                      type="button"
                      key={item.id}
                      data-testid="payee-code"
                      aria-pressed={index === i}
                      className={`payee-segment ${index === i ? "payee-segment-active" : ""} ${i === 0 ? "payee-segment-first" : ""} ${i === items.length - 1 ? "payee-segment-last" : ""}`}
                      onClick={() => motion.go(i)}
                    >
                      {index === i && <Icon name="Check" size={16} />}
                      <span>{labels[i]}</span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className="payee-add-another"
                    onClick={addQr}
                  >
                    <Icon name="Plus" size={18} />
                    <span>{copy.addAnother}</span>
                  </button>
                )}
              </div>

              {code?.verdict === "eligible" && (
                <div className="payee-export-card">
                  {code.deviations.length > 0 && (
                    <button
                      type="button"
                      className="compat-pill"
                      onClick={() => setCompatOpen(true)}
                    >
                      <Icon name="Info" size={14} />
                      <span>{m.sheets.entry.compatibilityWarning}</span>
                      <Icon name="ChevronRight" size={14} />
                    </button>
                  )}
                  {code.reference && (
                    <div className="reference-row">
                      <button
                        type="button"
                        className="reference-trigger"
                        onClick={() => setRefOpen(true)}
                      >
                        <span>{m.sheets.entry.referenceValueLabel}</span>
                        <Icon name="Info" size={14} />
                      </button>
                      <span className="reference-val">{code.reference}</span>
                    </div>
                  )}
                  <QrExportActions
                    className="payee-export-buttons"
                    raw={qr.payload}
                    name={qr.qrNameOverride || code.qrName}
                    provider={providerInfo}
                    m={m}
                    tell={tell}
                    onExport={() => void engine.recordQrExport(qr.id)}
                  />
                </div>
              )}

              <div className="qr-heading-row">
                <div className="qr-heading-copy" key={qr.id}>
                  <div className="qr-heading-title">
                    {copy.qrTitle(qrLabel)}
                  </div>
                  <div className="qr-heading-subtitle">{qrSubtitle}</div>
                </div>
                <button
                  type="button"
                  className={`icon-btn icon-btn-lg qr-star-btn ${favorite ? "accent-icon" : "muted-icon"}`}
                  aria-label={
                    favorite
                      ? m.sheets.entry.removeFavorite
                      : m.sheets.entry.addFavorite
                  }
                  onClick={() => {
                    void engine.toggleFavorite(qr.id).then((ok) => {
                      if (ok) {
                        tell(
                          favorite ? copy.unfavorited : copy.favorited(qrLabel),
                        );
                      }
                    });
                  }}
                >
                  <Icon name={favorite ? "StarFilled" : "Star"} size={22} />
                </button>
              </div>

              <ListGroup>
                {actions.map(([icon, label, view]) => (
                  <ListRow
                    key={view}
                    icon={icon}
                    label={label}
                    chevron
                    onClick={() =>
                      openSheet({ kind: "qr", qrId: qr.id, view })
                    }
                  />
                ))}
              </ListGroup>

              <div className="payee-danger-wrap">
                <ListRow
                  testID="open-delete-qr"
                  icon="Trash2"
                  variant="destructive"
                  label={m.sheets.entry.deleteConfirm}
                  onClick={() => setDeleting("qr")}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {menu && (
        <AnchoredMenu
          anchor={menu}
          align="end"
          onClose={() => setMenu(undefined)}
          items={[
            { icon: "Pencil", label: copy.edit, on: editPayee },
            { icon: "Plus", label: m.library.addQr, on: addQr },
            {
              icon: "Trash2",
              label: copy.remove,
              variant: "destructive",
              on: () => setDeleting("payee"),
            },
          ]}
        />
      )}

      {deleting === "qr" && qr && (
        <DeleteQrDialog
          qrId={qr.id}
          state={state}
          m={m}
          onDismiss={() => setDeleting(undefined)}
          onRemoved={() => {
            if (items.length <= 1) {
              onCloseAll();
            }
          }}
        />
      )}

      {deleting === "payee" && payee && (
        <AlertDialog
          title={copy.remove}
          destructive
          icon="Trash2"
          confirmLabel={copy.remove}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => {
            setDeleting(undefined);
            void engine.removePayee(payee.id).then((ok) => {
              if (ok) {
                onCloseAll();
              }
            });
          }}
          m={m}
        >
          <p className="dialog-text">
            {copy.confirmRemove(name, items.length)}
          </p>
        </AlertDialog>
      )}

      {compatOpen && code && (
        <Dialog
          title={m.sheets.entry.compatibilityWarning}
          tone="warning"
          onDismiss={() => setCompatOpen(false)}
          m={m}
        >
          {code.deviations.map((key) => (
            <p key={key} className="dialog-text">
              {m.sheets.entry.compatibilityReasons[key]}
            </p>
          ))}
          <p className="dialog-text muted">
            {m.sheets.entry.compatibilityHint}
          </p>
        </Dialog>
      )}

      {refOpen && code?.reference && (
        <Dialog
          title={m.sheets.entry.referenceValueLabel}
          onDismiss={() => setRefOpen(false)}
          m={m}
        >
          <p className="dialog-text">{code.reference}</p>
          <p className="dialog-text muted">{m.sheets.entry.referenceAdvice}</p>
        </Dialog>
      )}
    </div>
  );
}
