import { QrInbox } from "../../features/scan/QrInbox";
import { ScannerSheet } from "../../features/scan/ScannerSheet";
import { useApp } from "../AppProvider";
import { isPayeePageSheet, sheetIdentity } from "./sheetState";
import type { ActiveSheet } from "./sheetState";
import { resolveSheetChrome } from "./sheetChrome";
import { useMessages } from "../../i18n/Localization";
import { shape } from "../../ui/theme/tokens";
import { BottomSheet } from "../../ui/components/BottomSheet";
import { StatusNotice } from "../../ui/components/StatusNotice";
import { Button } from "../../ui/components/Button";
import { ListRow } from "../../ui/components/ListRow";
import { ListGroup } from "../../ui/components/ListGroup";
import { Tap } from "../../ui/components/Tap";
import { Glyph } from "../../ui/components/Glyph";
import { useColors } from "../../ui/theme/ThemeProvider";
import { HowItWorksSheet } from "../../features/settings/HowItWorksSheet";
import { ListingPreview } from "../../features/discover/ListingPreview";
import { ListingSheet } from "../../features/discover/ListingSheet";
import { PayeeSheet } from "../../features/payees/PayeeSheet";
import { QrSheet } from "../../features/qr/QrSheet";
import { RecentScans } from "../../features/scan/RecentScans";
import { Stashes } from "../../features/scan/Stashes";
import { ScanReviewSheet } from "../../features/scan/ScanReviewSheet";

type SortConfig = {
  readonly recent: boolean;
  readonly setRecent: (recent: boolean) => void;
};

export function AppSheet({
  message,
  sort,
}: {
  readonly message: string;
  readonly sort: SortConfig;
}) {
  const messages = useMessages();
  const { state, sheets, engine } = useApp();
  const colors = useColors();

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
          messages,
        });
        const qr = chrome.duplicateQr;
        const favorite = chrome.favorite;
        return (
          <BottomSheet
            key={entry.id}
            sheetId={entry.id}
            covered={!isTop}
            centerQr={chrome.centerQr && !chrome.compactScan}
            compactScan={chrome.compactScan}
            initialFraction={
              active.kind === "recent" || active.kind === "stashes"
                ? 0.6
                : active.kind === "listing" && !active.listing.sourceOnly
                  ? 0.88
                  : undefined
            }
            animated={entry.animated}
            closeLabel={messages.sheets.close}
            overlay={isTop ? <StatusNotice text={message} /> : undefined}
            contentKey={sheetIdentity(entry.sheet)}
            closing={entry.closing}
            onDismiss={sheets.onDismiss}
            title={chrome.title}
            headerAction={
              qr && (
                <Tap
                  label={
                    favorite
                      ? messages.sheets.entry.removeFavorite
                      : messages.sheets.entry.addFavorite
                  }
                  feedback="pill"
                  on={() => void engine.toggleFavorite(qr.id)}
                  layout={{
                    width: 48,
                    height: 48,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                  style={{
                    background: favorite ? colors.primaryContainer : undefined,
                    cornerRadius: shape.full,
                  }}
                >
                  <Glyph
                    name="Star"
                    color={
                      favorite
                        ? colors.onPrimaryContainer
                        : colors.onSurfaceVariant
                    }
                  />
                </Tap>
              )
            }
            subtitle={chrome.subtitle}
            onClose={sheets.dismiss}
          >
            <SheetBody
              sheet={entry.sheet}
              parent={sheets.stack[index - 1]?.sheet}
              closing={entry.closing}
              sort={sort}
            />
          </BottomSheet>
        );
      })}
    </>
  );
}

function SheetBody({
  sheet,
  parent,
  closing,
  sort,
}: {
  readonly sheet: ActiveSheet;
  readonly parent?: ActiveSheet;
  readonly closing: boolean;
  readonly sort: SortConfig;
}) {
  const messages = useMessages();
  const { engine, sheets } = useApp();

  switch (sheet.kind) {
    case "scanner":
      return closing ? null : <ScannerSheet />;
    case "add":
      return (
        <>
          <Button
            variant="primary"
            icon="ScanLine"
            label={messages.sheets.add.scanCamera}
            on={() => sheets.openSheet({ kind: "scanner" })}
          />
          <Button
            variant="secondary"
            icon="Image"
            label={messages.sheets.add.choosePhoto}
            on={() => {
              void engine.scan("photo").then((nextSheet) => {
                if (nextSheet) {
                  sheets.openSheet(nextSheet);
                }
              });
            }}
          />
        </>
      );
    case "inbox":
      return <QrInbox payloads={sheet.payloads} />;
    case "stashes":
      return <Stashes />;
    case "recent":
      return <RecentScans />;
    case "payee":
      return <PayeeSheet payeeId={sheet.payeeId} />;
    case "sort":
      return <SortSheet recent={sort.recent} setRecent={sort.setRecent} />;
    case "qr":
      return (
        <QrSheet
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
          scanId={sheet.scanId}
          view={sheet.view}
          fromInbox={parent?.kind === "inbox"}
        />
      );
    case "listingPreview":
      return <ListingPreview {...sheet} />;
    case "listing":
      return <ListingSheet listing={sheet.listing} />;
    case "howItWorks":
      return <HowItWorksSheet />;
  }
}

function SortSheet({ recent, setRecent }: SortConfig) {
  const messages = useMessages();
  const {
    sheets: { close },
  } = useApp();
  const options = [
    { label: messages.sheets.sort.newest, recent: false },
    { label: messages.sheets.sort.recentlyUsed, recent: true },
  ];

  return (
    <ListGroup>
      {options.map((option) => (
        <ListRow
          key={option.label}
          label={option.label}
          selected={recent === option.recent}
          on={() => {
            setRecent(option.recent);
            close();
          }}
        />
      ))}
    </ListGroup>
  );
}
