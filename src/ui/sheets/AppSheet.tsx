import { useEffect } from "react";
import { useCopy } from "../../theme/copy";
import type { AppCopy } from "../../theme/copy";
import type { ThemePreference } from "../../domain/library";
import { usePlatform } from "../../platform/qrPlatform";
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
  sheet: SheetState;
  closing: boolean;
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
  copy: AppCopy,
): string {
  if (sheet.kind === "entry") {
    if (sheet.mode === "details") {
      return library.resolveEntry(sheet.entry).name;
    }
    return copy.sheets.titles[sheet.mode];
  }
  return copy.sheets.titles[sheet.kind];
}

function resolveContentKey(sheet: ActiveSheet): string {
  return sheet.kind === "entry"
    ? `${sheet.mode}:${sheet.entry.id}`
    : sheet.kind;
}

export function AppSheet({
  sheet,
  closing,
  openSheet,
  close,
  library,
  sort,
  filters,
  tell,
}: Props) {
  const copy = useCopy();
  const platform = usePlatform();
  const isOpen = sheet.kind !== "closed";

  useEffect(() => {
    if (!isOpen || platform.os !== "android") {
      return;
    }
    let live = true;
    platform
      .setSheetBack(true)
      .then((back) => {
        if (back && live) {
          close();
        }
      })
      .catch(() => tell(copy.app.backButtonFailed));
    return () => {
      live = false;
      void platform.setSheetBack(false);
    };
  }, [isOpen, platform, close, tell, copy]);

  if (sheet.kind === "closed") {
    return null;
  }

  return (
    <BottomSheet
      contentKey={resolveContentKey(sheet)}
      closing={closing}
      title={resolveSheetTitle(sheet, library, copy)}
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
  const copy = useCopy();

  switch (sheet.kind) {
    case "settings":
      return <SettingsSheet library={library} />;
    case "add":
      return (
        <ListGroup>
          <Action
            icon="Camera"
            label={copy.sheets.add.scanCamera}
            on={() => library.scan("camera")}
          />
          <Action
            icon="Image"
            label={copy.sheets.add.choosePhoto}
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
            <Label muted>{copy.sheets.recent.empty}</Label>
          )}
          <Action
            variant="primary"
            label={copy.sheets.recent.addQr}
            on={() => openSheet({ kind: "add" })}
          />
        </>
      );
    case "sort":
      return <SortSheet recent={sort.recent} setRecent={sort.setRecent} close={close} />;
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
  const copy = useCopy();
  const { theme, setTheme, removeCopy } = library;

  return (
    <>
      <Label font="name">{copy.sheets.settings.appearance}</Label>
      <ListGroup>
        {THEME_OPTIONS.map((option) => (
          <Action
            key={option.value}
            label={copy.sheets.settings.themes[option.value]}
            icon={option.icon}
            selected={theme === option.value}
            on={() => setTheme(option.value)}
          />
        ))}
      </ListGroup>
      <Action
        icon="Trash2"
        label={copy.sheets.settings.removeCopy}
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
  const copy = useCopy();
  const options = [
    { label: copy.sheets.sort.newest, recent: false },
    { label: copy.sheets.sort.recentlyUsed, recent: true },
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
  const copy = useCopy();

  return (
    <>
      <Label font="name">{copy.sheets.filters.typeHeading}</Label>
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
            label={category || copy.sheets.filters.allOption}
            selected={config.tag === category}
            on={() => config.setTag(category)}
          />
        ))}
      </ListGroup>
      <Action
        variant="primary"
        label={copy.sheets.filters.apply}
        on={close}
      />
    </>
  );
}
