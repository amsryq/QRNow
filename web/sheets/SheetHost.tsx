import { isPayeePageSheet } from "../../src/app/navigation/sheetState";
import type {
  ActiveSheet,
  SheetController,
} from "../../src/app/navigation/sheetState";
import { resolveSheetChrome } from "../../src/app/navigation/sheetChrome";
import type { LibraryState } from "../../src/app/libraryEngine";
import type { AppMessages } from "../../src/i18n/messages";
import { engine } from "../platform";
import {
  BottomSheet,
  Button,
  Icon,
  ListGroup,
  ListRow,
  StatusNotice,
} from "../ui/primitives";
import { Camera } from "../components/QrPreview";
import { PayeeEditorSheet, QrDetailSheet } from "./QrSheets";
import { RecentScansSheet, ScanReviewSheet } from "./ScanSheets";
import { ListingPreviewSheet, ListingSheet } from "./ListingSheets";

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
        const parent = sheets.stack[index - 1]?.sheet;
        const chrome = resolveSheetChrome({
          active,
          parent,
          items: state.items,
          history: state.history,
          pendingFavoriteId: state.pendingFavoriteId,
          messages: m,
        });
        const qr = chrome.duplicateQr;
        const favorite = chrome.favorite;

        return (
          <BottomSheet
            key={entry.id}
            covered={!isTop}
            compactScan={chrome.compactScan}
            closing={entry.closing}
            closeLabel={m.sheets.close}
            title={chrome.title}
            subtitle={chrome.subtitle}
            headerAction={
              qr && (
                <button
                  type="button"
                  className={`icon-btn icon-btn-md sheet-fav-btn ${favorite ? "sheet-fav-active" : "muted-icon"}`}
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
