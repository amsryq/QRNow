import { useLibraryEngine, useLibraryState } from "../../app/AppProvider";
import type { ActiveSheet, SheetState } from "../../app/sheetState";
import { formatQrTag } from "../../domain/duitnow";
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

export type FilterSheetConfig = {
  readonly group: string;
  readonly groups: ReadonlyArray<string>;
  readonly setGroup: (group: string) => void;
  readonly category?: string;
  readonly categories?: ReadonlyArray<string>;
  readonly setCategory?: (category: string) => void;
  readonly categoryHeading?: string;
};

type Props = {
  readonly message: string;
  readonly sheet: SheetState;
  readonly nested: boolean;
  readonly onBack: () => void;
  readonly closing: boolean;
  readonly onDismiss: () => void;
  readonly openSheet: (next: ActiveSheet) => void;
  readonly onReviewQr: (qrId: string) => void;
  readonly close: () => void;
  readonly sort: {
    readonly recent: boolean;
    readonly setRecent: (recent: boolean) => void;
  };
  readonly filters: FilterSheetConfig;
  readonly tell: (message: string) => void;
};

function resolveSheetTitle(
  sheet: ActiveSheet,
  payees: ReadonlyArray<Payee>,
  history: ReadonlyArray<ScanEvent>,
  items: ReturnType<typeof useLibraryState>["items"],
  messages: AppMessages,
): string {
  switch (sheet.kind) {
    case "qr": {
      if (sheet.view === "details") {
        const item = findSavedItemById(items, sheet.qrId);
        if (item?.kind === "qr") {
          const payee = payees.find((p) => p.id === item.payeeId);
          return payee
            ? payeeDisplayName(payee)
            : formatQrTag(item.payload);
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
  sheet,
  nested,
  onBack,
  closing,
  onDismiss,
  openSheet,
  onReviewQr,
  close,
  sort,
  filters,
  tell,
}: Props) {
  const messages = useMessages();
  const state = useLibraryState();

  if (sheet.kind === "closed") {
    return null;
  }

  return (
    <BottomSheet
      backLabel={messages.settings.back}
      closeLabel={messages.sheets.close}
      overlay={<StatusNotice text={message} />}
      contentKey={resolveContentKey(sheet)}
      nested={nested}
      onBack={onBack}
      closing={closing}
      onDismiss={onDismiss}
      title={resolveSheetTitle(
        sheet,
        state.payees,
        state.history,
        state.items,
        messages,
      )}
      onClose={close}
    >
      <SheetBody
        sheet={sheet}
        openSheet={openSheet}
        onReviewQr={onReviewQr}
        onBack={onBack}
        close={close}
        sort={sort}
        filters={filters}
        tell={tell}
      />
    </BottomSheet>
  );
}

function SheetBody({
  sheet,
  openSheet,
  onReviewQr,
  onBack,
  close,
  sort,
  filters,
  tell,
}: {
  readonly sheet: ActiveSheet;
  readonly openSheet: (next: ActiveSheet) => void;
  readonly onReviewQr: (qrId: string) => void;
  readonly onBack: () => void;
  readonly close: () => void;
  readonly sort: Props["sort"];
  readonly filters: FilterSheetConfig;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const engine = useLibraryEngine();

  switch (sheet.kind) {
    case "add":
      return (
        <ListGroup>
          <Action
            icon="Camera"
            label={messages.sheets.add.scanCamera}
            on={() => {
              void engine.scan("camera").then((nextSheet) => {
                if (nextSheet) {
                  openSheet(nextSheet);
                }
              });
            }}
          />
          <Action
            icon="Image"
            label={messages.sheets.add.choosePhoto}
            on={() => {
              void engine.scan("photo").then((nextSheet) => {
                if (nextSheet) {
                  openSheet(nextSheet);
                }
              });
            }}
          />
        </ListGroup>
      );
    case "stashes":
      return (
        <Stashes
          openSheet={openSheet}
          onReviewQr={onReviewQr}
          close={close}
        />
      );
    case "recent":
      return (
        <RecentScans openSheet={openSheet} onReviewQr={onReviewQr} />
      );
    case "payee":
      return (
        <PayeeSheet
          editing={sheet.editing}
          onEdit={() => openSheet({ ...sheet, editing: true })}
          onOpenQr={(qrId) =>
            openSheet({ kind: "qr", qrId, view: "details" })
          }
          onClose={close}
          payeeId={sheet.payeeId}
          tell={tell}
        />
      );
    case "sort":
      return (
        <SortSheet
          recent={sort.recent}
          setRecent={sort.setRecent}
          close={close}
        />
      );
    case "filters":
      return <FilterSheet config={filters} close={close} />;
    case "qr":
      return (
        <QrSheet
          qrId={sheet.qrId}
          view={sheet.view}
          openSheet={openSheet}
          onBack={onBack}
          onClose={close}
          tell={tell}
        />
      );
    case "scan":
      return (
        <ScanReviewSheet
          scanId={sheet.scanId}
          view={sheet.view}
          openSheet={openSheet}
          onReviewQr={onReviewQr}
          onClose={close}
          tell={tell}
        />
      );
    case "listing":
      return <ListingSheet listing={sheet.listing} onClose={close} />;
  }
}

function SortSheet({
  recent,
  setRecent,
  close,
}: {
  readonly recent: boolean;
  readonly setRecent: (recent: boolean) => void;
  readonly close: () => void;
}) {
  const messages = useMessages();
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

function FilterSheet({
  config,
  close,
}: {
  readonly config: FilterSheetConfig;
  readonly close: () => void;
}) {
  const messages = useMessages();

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
