import { ScannerSheet } from "./ScannerSheet";
import { useApp } from "../../app/AppProvider";
import { sheetIdentity } from "../../app/sheetState";
import type { ActiveSheet } from "../../app/sheetState";
import { formatQrTag } from "../../domain/duitnow";
import type {
  DiscoverFilterGroup,
  SavedFilterGroup,
} from "../../domain/library";
import { findSavedItemById, inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, ScanEvent } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import type { AppMessages } from "../../theme/messages";
import { BottomSheet } from "../primitives/BottomSheet";
import { StatusNotice } from "../primitives/StatusNotice";
import { Button, ListRow, Label, ListGroup } from "../primitives/kit";
import { HowItWorksSheet } from "./HowItWorksSheet";
import { ListingSheet } from "./ListingSheet";
import { PayeeSheet } from "./PayeeSheet";
import { QrSheet } from "./QrSheet";
import { RecentScans, Stashes } from "./RecentScans";
import { ScanReviewSheet } from "./ScanReviewSheet";

export type FilterSheetConfig<G extends string = string> = {
  readonly group: G;
  readonly groups: ReadonlyArray<G>;
  readonly setGroup: (group: G) => void;
  readonly category?: string;
  readonly categories?: ReadonlyArray<string>;
  readonly setCategory?: (category: string) => void;
  readonly categoryHeading?: string;
};

type SheetFilters = {
  readonly saved: FilterSheetConfig<SavedFilterGroup>;
  readonly discover: FilterSheetConfig<DiscoverFilterGroup>;
};

type SortConfig = {
  readonly recent: boolean;
  readonly setRecent: (recent: boolean) => void;
};

function formatQrHeaderSubtitle(payload: string): string | undefined {
  const { code, provider, cityHint } = inspectQrPayload(payload);
  if (!code) {
    return undefined;
  }
  const eligible = code.verdict === "eligible";
  const subtitle = [provider, cityHint, eligible && formatQrTag(code.raw)]
    .filter(Boolean)
    .join(" · ");
  return subtitle || undefined;
}

function resolveSheetHeader(
  sheet: ActiveSheet,
  payees: ReadonlyArray<Payee>,
  history: ReadonlyArray<ScanEvent>,
  items: ReturnType<typeof useApp>["state"]["items"],
  messages: AppMessages,
): { readonly title: string; readonly subtitle?: string } {
  switch (sheet.kind) {
    case "qr": {
      if (sheet.view === "details" || sheet.view === "duplicate") {
        const item = findSavedItemById(items, sheet.qrId);
        if (item?.kind === "qr") {
          const payee = payees.find((p) => p.id === item.payeeId);
          return {
            title:
              sheet.view === "details"
                ? payee
                  ? payeeDisplayName(payee)
                  : formatQrTag(item.payload)
                : messages.sheets.titles.duplicate,
            subtitle: formatQrHeaderSubtitle(item.payload),
          };
        }
      }
      return { title: messages.sheets.titles[sheet.view] };
    }
    case "scan": {
      if (sheet.view === "preview") {
        return { title: messages.sheets.titles.preview };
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
      return { title, subtitle: formatQrHeaderSubtitle(event.payload) };
    }
    case "listing":
      return { title: messages.sheets.titles.listing };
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
      const subtitle =
        [
          payee.lookupKey ? messages.sheets.payee.linkedContact : undefined,
          count > 0 ? messages.library.qrCount(count) : undefined,
        ]
          .filter(Boolean)
          .join(" · ") || undefined;
      return {
        title: payeeDisplayName(payee),
        subtitle,
      };
    }
    case "scanner":
      return { title: messages.sheets.add.scanCamera };
    case "add":
    case "recent":
    case "stashes":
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
  const { state, sheets } = useApp();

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
        const payload =
          active.kind === "qr" &&
          (active.view === "details" || active.view === "duplicate")
            ? state.items.find(
                (item): item is Extract<typeof item, { kind: "qr" }> =>
                  item.id === active.qrId && item.kind === "qr",
              )?.payload
            : active.kind === "scan" && active.view !== "preview"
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
            centerQr={centerQr}
            initialFraction={active.kind === "recent" ? 0.6 : undefined}
            animated={entry.animated}
            closeLabel={messages.sheets.close}
            overlay={isTop ? <StatusNotice text={message} /> : undefined}
            contentKey={sheetIdentity(entry.sheet)}
            closing={entry.closing}
            onDismiss={sheets.onDismiss}
            title={header.title}
            subtitle={header.subtitle}
            onClose={sheets.dismiss}
          >
            <SheetBody
              sheet={entry.sheet}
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
  closing,
  sort,
  filters,
}: {
  readonly sheet: ActiveSheet;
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
      return <QrSheet qrId={sheet.qrId} view={sheet.view} />;
    case "scan":
      return <ScanReviewSheet scanId={sheet.scanId} view={sheet.view} />;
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
  const {
    sheets: { close },
  } = useApp();

  return (
    <>
      <Label font="name">{messages.sheets.filters.typeHeading}</Label>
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
          <Label font="name">{config.categoryHeading}</Label>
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
      <Button
        variant="primary"
        label={messages.sheets.filters.apply}
        on={close}
      />
    </>
  );
}
