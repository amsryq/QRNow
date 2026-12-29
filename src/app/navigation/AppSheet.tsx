import { QrInbox } from "../../features/scan/QrInbox";
import { ScannerSheet } from "../../features/scan/ScannerSheet";
import { useApp } from "../AppProvider";
import { isPayeePageSheet, sheetIdentity } from "./sheetState";
import type { ActiveSheet } from "./sheetState";
import { findSavedQrByPayload } from "../../features/library/queries";
import { inspectQrPayload } from "../../features/qr/metadata";
import type { ScanEvent } from "../../types/models";
import { useMessages } from "../../i18n/Localization";
import type { AppMessages } from "../../i18n/messages";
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
import { listingLocation } from "../../features/library/view";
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

function resolveSheetHeader(
  sheet: ActiveSheet,
  history: ReadonlyArray<ScanEvent>,
  messages: AppMessages,
): {
  readonly title: string;
  readonly subtitle?: string;
} {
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
        const header = resolveSheetHeader(active, state.history, messages);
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
        const scan =
          active.kind === "scan" &&
          centerQr &&
          payload &&
          !findSavedQrByPayload(state.items, payload);
        const parent = sheets.stack[index - 1]?.sheet;
        return (
          <BottomSheet
            key={entry.id}
            sheetId={entry.id}
            covered={!isTop}
            centerQr={centerQr && !scan}
            compactScan={!!scan}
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
            title={scan ? messages.sheets.payee.scanned : header.title}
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
            subtitle={
              scan
                ? parent?.kind === "recent" || parent?.kind === "stashes"
                  ? messages.sheets.payee.fromRecent
                  : messages.sheets.payee.unsaved
                : header.subtitle
            }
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
