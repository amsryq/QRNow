import { useMessages } from "../../theme/Localization";
import type { AppMessages } from "../../theme/messages";
import { StatusNotice } from "../primitives/StatusNotice";
import type { LibraryController } from "../../state/useLibrary";
import type { FilterState } from "../../state/useSearch";
import type { ActiveSheet, SheetState } from "../../state/useSheet";
import { BottomSheet } from "../primitives/BottomSheet";
import { Action, Label, ListGroup } from "../primitives/kit";
import { EntrySheet } from "./EntrySheet";
import { PayeeSheet } from "./PayeeSheet";
import { RecentScans, Stashes } from "./RecentScans";

export type FilterSheetConfig = FilterState & {
  groups: ReadonlyArray<string>;
  categoryHeading?: string;
};

type Props = {
  message: string;
  sheet: SheetState;
  nested: boolean;
  onBack: () => void;
  closing: boolean;
  onDismiss: () => void;
  openSheet: (next: ActiveSheet) => void;
  close: () => void;
  library: LibraryController;
  sort: {
    recent: boolean;
    setRecent: (recent: boolean) => void;
  };
  filters: FilterSheetConfig;
  tell: (message: string) => void;
};

function resolveSheetTitle(
  sheet: ActiveSheet,
  library: LibraryController,
  messages: AppMessages,
): string {
  if (sheet.kind === "entry") {
    if (sheet.mode === "details") {
      return library.resolveEntry(sheet.entry).name;
    }
    return messages.sheets.titles[sheet.mode];
  }
  if (sheet.kind === "payee") {
    if (sheet.editing) {
      return messages.sheets.payee.edit;
    }
    const payee = library.payees.find((item) => item.id === sheet.payeeId);
    return (
      payee?.cachedName ?? payee?.manualName ?? messages.sheets.titles.payee
    );
  }
  return messages.sheets.titles[sheet.kind];
}

function resolveContentKey(sheet: ActiveSheet): string {
  if (sheet.kind === "entry") {
    return `${sheet.mode}:${sheet.entry.id}`;
  }
  if (sheet.kind === "payee") {
    return `${sheet.kind}:${sheet.payeeId}:${Boolean(sheet.editing)}`;
  }
  return sheet.kind;
}

export function AppSheet({
  message,
  sheet,
  nested,
  onBack,
  closing,
  onDismiss,
  openSheet,
  close,
  library,
  sort,
  filters,
  tell,
}: Props) {
  const messages = useMessages();
  if (sheet.kind === "closed") {
    return null;
  }

  return (
    <BottomSheet
      closeLabel={messages.sheets.close}
      overlay={<StatusNotice text={message} />}
      contentKey={resolveContentKey(sheet)}
      nested={nested}
      onBack={onBack}
      closing={closing}
      onDismiss={onDismiss}
      title={resolveSheetTitle(sheet, library, messages)}
      onClose={close}
    >
      <SheetBody
        sheet={sheet}
        openSheet={openSheet}
        close={close}
        library={library}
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
  close,
  library,
  sort,
  filters,
  tell,
}: {
  sheet: ActiveSheet;
  openSheet: (next: ActiveSheet) => void;
  close: () => void;
  library: LibraryController;
  sort: Props["sort"];
  filters: FilterSheetConfig;
  tell: (message: string) => void;
}) {
  const messages = useMessages();

  switch (sheet.kind) {
    case "add":
      return (
        <ListGroup>
          <Action
            icon="Camera"
            label={messages.sheets.add.scanCamera}
            on={() => library.scan("camera")}
          />
          <Action
            icon="Image"
            label={messages.sheets.add.choosePhoto}
            on={() => library.scan("photo")}
          />
        </ListGroup>
      );
    case "stashes":
      return <Stashes library={library} close={close} />;
    case "recent":
      return <RecentScans library={library} openSheet={openSheet} />;
    case "payee":
      return (
        <PayeeSheet
          editing={sheet.editing}
          onEdit={() => openSheet({ ...sheet, editing: true })}
          payeeId={sheet.payeeId}
          library={library}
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
    case "entry":
      return (
        <EntrySheet
          entry={sheet.entry}
          mode={sheet.mode}
          openSheet={openSheet}
          library={library}
          tell={tell}
        />
      );
  }
}

function SortSheet({
  recent,
  setRecent,
  close,
}: {
  recent: boolean;
  setRecent: (recent: boolean) => void;
  close: () => void;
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
  config: FilterSheetConfig;
  close: () => void;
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
      {config.categoryHeading && (
        <>
          <Label font="name">{config.categoryHeading}</Label>
          <ListGroup>
            {["", ...config.categories].map((category) => (
              <Action
                key={category}
                label={category || messages.sheets.filters.allOption}
                selected={config.tag === category}
                on={() => config.setTag(category)}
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
