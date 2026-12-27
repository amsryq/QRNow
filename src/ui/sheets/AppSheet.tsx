import { View } from "nitro-ui-renderer";
import { QrInbox } from "./QrInbox";
import { ScannerSheet } from "./ScannerSheet";
import { useApp } from "../../app/AppProvider";
import { sheetIdentity } from "../../app/sheetState";
import type { ActiveSheet } from "../../app/sheetState";
import type {
  DiscoverFilterGroup,
  SavedFilterGroup,
} from "../../domain/library";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, ScanEvent } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import type { AppMessages } from "../../theme/messages";
import { shape, spacing } from "../../theme/tokens";
import { BottomSheet } from "../primitives/BottomSheet";
import { StatusNotice } from "../primitives/StatusNotice";
import { Button, ListRow, Label, ListGroup, Tap, Glyph, useColors } from "../primitives/kit";
import { HowItWorksSheet } from "./HowItWorksSheet";
import { listingLocation } from "../presenters/libraryView";
import { ListingPreview, ListingSheet } from "./ListingSheet";
import { PayeeSheet } from "./PayeeSheet";
import { QrSheet } from "./QrSheet";
import { RecentScans, Stashes } from "./RecentScans";
import { ScanReviewSheet } from "./ScanReviewSheet";

export type FilterSheetConfig<G extends string = string> = {
  readonly groupHeading: string;
  readonly group: G;
  readonly groups: ReadonlyArray<G>;
  readonly setGroup: (group: G) => void;
  readonly category?: string;
  readonly categories?: ReadonlyArray<string>;
  readonly setCategory?: (category: string) => void;
  readonly categoryHeading?: string;
  readonly onApply?: () => void;
};

type SheetFilters = {
  readonly saved: FilterSheetConfig<SavedFilterGroup>;
  readonly discover: FilterSheetConfig<DiscoverFilterGroup>;
};

type SortConfig = {
  readonly recent: boolean;
  readonly setRecent: (recent: boolean) => void;
};

function resolveSheetHeader(
  sheet: ActiveSheet,
  payees: ReadonlyArray<Payee>,
  history: ReadonlyArray<ScanEvent>,
  items: ReturnType<typeof useApp>["state"]["items"],
  messages: AppMessages,
): {
  readonly title: string;
  readonly subtitle?: string;
} {
  switch (sheet.kind) {
    case "qr":
      return { title: messages.sheets.titles[sheet.view] };
    case "scan": {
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
      return { title: sheet.view === "info" ? messages.sheets.titles.info : "DuitNow QR", subtitle: sheet.listing.name };
    case "listing":
      return {
        title: sheet.listing.name,
        subtitle: listingLocation(sheet.listing) || sheet.listing.institutionType,
      };
    case "payee": {
      if (sheet.editing) {
        return { title: messages.sheets.payee.edit };
      }
      const payee = payees.find((item) => item.id === sheet.payeeId);
      if (!payee) {
        return { title: messages.sheets.titles.payee };
      }
      const count = items.filter(
        (entry) => entry.kind === "qr" && entry.payeeId === payee.id,
      ).length;
      return {
        title: payeeDisplayName(payee),
        subtitle: [
          sheet.fromContacts && messages.sheets.payee.openedFromConnectedApp,
          count > 1 && messages.library.qrCount(count),
        ].filter(Boolean).join(" · ") || undefined,
      };
    }
    case "scanner":
      return { title: messages.sheets.add.scanCamera };
    case "recent":
    case "stashes":
      return { title: messages.sheets.titles.recent };
    case "add":
    case "inbox":
    case "sort":
    case "filters":
    case "howItWorks":
      return { title: messages.sheets.titles[sheet.kind] };
  }
}

export function AppSheet({
  message,
  sort,
  filters,
}: {
  readonly message: string;
  readonly sort: SortConfig;
  readonly filters: SheetFilters;
}) {
  const messages = useMessages();
  const { state, sheets, engine } = useApp();
  const colors = useColors();

  if (!sheets.stack.length) {
    return null;
  }

  return (
    <>
      {sheets.stack.map((entry, index) => {
        const header = resolveSheetHeader(
          entry.sheet,
          state.payees,
          state.history,
          state.items,
          messages,
        );
        const active = entry.sheet;
        const qr = active.kind === "qr" && (active.view === "details" || active.view === "duplicate")
          ? state.items.find((item) => item.id === active.qrId && item.kind === "qr")
          : undefined;
        const favorite = qr && (state.pendingFavoriteId === qr.id ? !qr.favorite : qr.favorite);
        const payload =
          qr?.kind === "qr" ? qr.payload
            : active.kind === "scan" &&
                (active.view === undefined || active.view === "review")
              ? state.history.find((event) => event.id === active.scanId)
                  ?.payload
              : undefined;
        const centerQr =
          !!payload && inspectQrPayload(payload).code?.verdict === "eligible";
        const isTop = index === sheets.stack.length - 1;
        return (
          <BottomSheet
            key={entry.id}
            sheetId={entry.id}
            covered={!isTop}
            centerQr={centerQr}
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
            title={header.title}
            headerAction={qr && (
              <Tap label={favorite ? messages.sheets.entry.removeFavorite : messages.sheets.entry.addFavorite}
                feedback="pill"
                on={() => void engine.toggleFavorite(qr.id)}
                layout={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
                style={{
                  background: favorite ? colors.primaryContainer : undefined,
                  cornerRadius: shape.full,
                }}>
                <Glyph
                  name="Star"
                  color={favorite ? colors.onPrimaryContainer : colors.onSurfaceVariant}
                />
              </Tap>
            )}
            subtitle={header.subtitle}
            footer={active.kind === "filters" && active.scope === "discover" ? (
              <Button label={messages.library.searchButton} on={() => {
                sheets.close();
                filters.discover.onApply?.();
              }} />
            ) : undefined}
            onClose={sheets.dismiss}
          >
            <SheetBody
              sheet={entry.sheet}
              parent={sheets.stack[index - 1]?.sheet}
              closing={entry.closing}
              sort={sort}
              filters={filters}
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
  filters,
}: {
  readonly sheet: ActiveSheet;
  readonly parent?: ActiveSheet;
  readonly closing: boolean;
  readonly sort: SortConfig;
  readonly filters: SheetFilters;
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
      return <PayeeSheet payeeId={sheet.payeeId} editing={sheet.editing} />;
    case "sort":
      return <SortSheet recent={sort.recent} setRecent={sort.setRecent} />;
    case "filters":
      return sheet.scope === "discover" ? (
        <FilterSheet config={filters.discover} />
      ) : (
        <FilterSheet config={filters.saved} />
      );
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

function FilterSheet<G extends string>({
  config,
}: {
  readonly config: FilterSheetConfig<G>;
}) {
  const messages = useMessages();
  const c = useColors();
  const {
    sheets: { close },
  } = useApp();

  return (
    <>
      <Label
        font="titleSmall"
        color={c.onSurfaceVariant}
        layout={{ paddingHorizontal: spacing.xs }}
      >
        {config.groupHeading}
      </Label>
      <ListGroup>
        {config.groups.map((option) => (
          <ListRow
            key={option}
            label={messages.sheets.filters.groupLabel(option)}
            selected={config.group === option}
            on={() => config.setGroup(option)}
          />
        ))}
      </ListGroup>
      {config.categoryHeading && config.setCategory && (
        <>
          <Label
            font="titleSmall"
            color={c.onSurfaceVariant}
            layout={{ marginTop: spacing.sm, paddingHorizontal: spacing.xs }}
          >
            {config.categoryHeading}
          </Label>
          <ListGroup>
            {["", ...(config.categories ?? [])].map((category) => (
              <ListRow
                key={category}
                label={category || messages.sheets.filters.allOption}
                selected={config.category === category}
                on={() => config.setCategory?.(category)}
              />
            ))}
          </ListGroup>
        </>
      )}
      {!config.onApply && (
        <View layout={{ marginTop: spacing.xs }}>
          <Button label={messages.sheets.filters.apply} on={close} />
        </View>
      )}
    </>
  );
}
