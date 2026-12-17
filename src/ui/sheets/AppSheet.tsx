import { ScannerSheet } from "./ScannerSheet";
import { useApp } from "../../app/AppProvider";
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
import { Action, Label, ListGroup } from "../primitives/kit";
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

function resolveSheetTitle(
  sheet: ActiveSheet,
  payees: ReadonlyArray<Payee>,
  history: ReadonlyArray<ScanEvent>,
  items: ReturnType<typeof useApp>["state"]["items"],
  messages: AppMessages,
): string {
  switch (sheet.kind) {
    case "qr": {
      if (sheet.view === "details") {
        const item = findSavedItemById(items, sheet.qrId);
        if (item?.kind === "qr") {
          const payee = payees.find((p) => p.id === item.payeeId);
          return payee ? payeeDisplayName(payee) : formatQrTag(item.payload);
        }
      }
      return messages.sheets.titles[sheet.view];
    }
    case "scan": {
      if (sheet.view === "preview") {
        return messages.sheets.titles.preview;
      }
      const event = history.find((item) => item.id === sheet.scanId);
      if (!event) {
        return messages.sheets.titles.scan;
      }
      const { code } = inspectQrPayload(event.payload);
      if (code?.verdict === "dynamic") {
        return messages.sheets.titles.temporary;
      }
      if (code?.verdict === "fixed") {
        return messages.sheets.titles.fixed;
      }
      return event.status === "UNHANDLED"
        ? messages.sheets.titles.scan
        : messages.sheets.titles.scanned;
    }
    case "listing":
      return messages.sheets.titles.listing;
    case "payee": {
      if (sheet.editing) {
        return messages.sheets.payee.edit;
      }
      const payee = payees.find((item) => item.id === sheet.payeeId);
      return payee ? payeeDisplayName(payee) : messages.sheets.titles.payee;
    }
    case "scanner":
      return messages.sheets.add.scanCamera;
    case "add":
    case "recent":
    case "stashes":
    case "sort":
    case "filters":
      return messages.sheets.titles[sheet.kind];
  }
}

function resolveContentKey(sheet: ActiveSheet): string {
  switch (sheet.kind) {
    case "qr":
      return `${sheet.view}:${sheet.qrId}`;
    case "scan":
      return `scan:${sheet.view ?? "review"}:${sheet.scanId}`;
    case "listing":
      return `listing:${sheet.listing.id}`;
    case "payee":
      return `${sheet.kind}:${sheet.payeeId}:${Boolean(sheet.editing)}`;
    case "scanner":
    case "add":
    case "recent":
    case "stashes":
    case "sort":
    case "filters":
      return sheet.kind;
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

  if (sheets.sheet.kind === "closed") {
    return null;
  }

  return (
    <BottomSheet
      backLabel={messages.settings.back}
      closeLabel={messages.sheets.close}
      overlay={<StatusNotice text={message} />}
      contentKey={resolveContentKey(sheets.sheet)}
      nested={sheets.nested}
      onBack={sheets.back}
      closing={sheets.closing}
      onDismiss={sheets.onDismiss}
      title={resolveSheetTitle(
        sheets.sheet,
        state.payees,
        state.history,
        state.items,
        messages,
      )}
      onClose={sheets.close}
    >
      <SheetBody sheet={sheets.sheet} sort={sort} filters={filters} />
    </BottomSheet>
  );
}

function SheetBody({
  sheet,
  sort,
  filters,
}: {
  readonly sheet: ActiveSheet;
  readonly sort: SortConfig;
  readonly filters: SheetFilters;
}) {
  const messages = useMessages();
  const { engine, sheets } = useApp();

  switch (sheet.kind) {
    case "scanner":
      return sheets.closing ? null : <ScannerSheet />;
    case "add":
      return (
        <ListGroup>
          <Action
            icon="Camera"
            label={messages.sheets.add.scanCamera}
            on={() => sheets.openSheet({ kind: "scanner" })}
          />
          <Action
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
        </ListGroup>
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
        <Action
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
          <Action
            key={option}
            label={option}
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
              <Action
                key={category}
                label={category || messages.sheets.filters.allOption}
                selected={config.category === category}
                on={() => config.setCategory?.(category)}
              />
            ))}
          </ListGroup>
        </>
      )}
      <Action
        variant="primary"
        label={messages.sheets.filters.apply}
        on={close}
      />
    </>
  );
}
