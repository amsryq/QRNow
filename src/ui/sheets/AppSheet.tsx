import { useMessages } from "../../theme/Localization";
import type { AppMessages } from "../../theme/messages";
import type { ThemePreference } from "../../domain/library";
import { StatusNotice } from "../primitives/StatusNotice";
import type { LibraryController } from "../../state/useLibrary";
import type { FilterState } from "../../state/useSearch";
import type { ActiveSheet, SheetState } from "../../state/useSheet";
import { BottomSheet } from "../primitives/BottomSheet";
import { EntityList } from "../primitives/Collection";
import { Action, Label, ListGroup } from "../primitives/kit";
import type { IconName } from "../primitives/kit";
import { toEntityRow } from "../presenters/entry";
import { EntrySheet } from "./EntrySheet";

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  icon: IconName;
}> = [
  { value: "System", icon: "Smartphone" },
  { value: "Light", icon: "Sun" },
  { value: "Dark", icon: "Moon" },
];

export type FilterSheetConfig = FilterState & {
  groups: ReadonlyArray<string>;
  categoryHeading: string;
};

type Props = {
  message: string;
  sheet: SheetState;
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
  return messages.sheets.titles[sheet.kind];
}

function resolveContentKey(sheet: ActiveSheet): string {
  return sheet.kind === "entry"
    ? `${sheet.mode}:${sheet.entry.id}`
    : sheet.kind;
}

export function AppSheet({
  message,
  sheet,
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
    case "settings":
      return <SettingsSheet library={library} />;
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
    case "recent":
      return (
        <>
          {library.queue.length ? (
            <EntityList
              items={library.queue.map((entry) =>
                toEntityRow(entry, (selected) => library.open(selected)),
              )}
            />
          ) : (
            <Label muted>{messages.sheets.recent.empty}</Label>
          )}
          <Action
            variant="primary"
            label={messages.sheets.recent.addQr}
            on={() => openSheet({ kind: "add" })}
          />
        </>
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

function SettingsSheet({ library }: { library: LibraryController }) {
  const messages = useMessages();
  const { theme, setTheme, removeCopy } = library;

  return (
    <>
      <Label font="name">{messages.sheets.settings.appearance}</Label>
      <ListGroup>
        {THEME_OPTIONS.map((option) => (
          <Action
            key={option.value}
            label={messages.sheets.settings.themes[option.value]}
            icon={option.icon}
            selected={theme === option.value}
            on={() => setTheme(option.value)}
          />
        ))}
      </ListGroup>
      <Action
        icon="Trash2"
        label={messages.sheets.settings.removeCopy}
        on={removeCopy}
      />
    </>
  );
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
      <Action variant="primary" label={messages.sheets.filters.apply} on={close} />
    </>
  );
}

