import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Mark from "../../assets/ui/Mark.svg";
import { MaterialControl } from "../primitives/MaterialControl";
import type { EntityRowData, TileItemData } from "../primitives/Collection";
import { Action, Glyph, Label, Tap, row, useColors } from "../primitives/kit";
import { TextField } from "../primitives/TextField";

export type LibraryScreenProps = {
  readonly brandTitle: string;
  readonly scrollKey: number;
  readonly bottomPadding: number;
  readonly headerActions: {
    readonly recentLabel: string;
    readonly settingsLabel: string;
    readonly onOpenRecent: () => void;
    readonly onOpenSettings: () => void;
  };
  readonly banner?: {
    readonly title: string;
    readonly subtitle: string;
  };
  readonly attention?: {
    readonly title: string;
    readonly onPress: () => void;
  };
  readonly search: {
    readonly placeholder: string;
    readonly filtersLabel: string;
    readonly onQueryChange: (text: string) => void;
    readonly filtered: boolean;
    readonly activeFilterLabel?: string;
    readonly onOpenFilters: () => void;
    readonly onClearFilters: () => void;
    readonly submitLabel?: string;
    readonly onSubmit?: () => void;
  };
  readonly favorites?: {
    readonly title: string;
    readonly items: Array<TileItemData>;
  };
  readonly list: {
    readonly heading: string;
    readonly items: Array<EntityRowData>;
    readonly showHeadingWhenEmpty?: boolean;
    readonly sort?: {
      readonly label: string;
      readonly onPress: () => void;
    };
  };
  readonly emptyState?: {
    readonly message: string;
    readonly clearLabel?: string;
    readonly onClear?: () => void;
  };
};

function Header({
  brandTitle,
  recentLabel,
  settingsLabel,
  onOpenRecent,
  onOpenSettings,
}: LibraryScreenProps["headerActions"] & { readonly brandTitle: string }) {
  const c = useColors();
  return (
    <View style={{ ...row, gap: 9, marginBottom: 14 }}>
      <Mark width={28} height={28} />
      <Label grow font="brand">
        {brandTitle}
      </Label>
      <Tap
        accessibilityLabel={recentLabel}
        testID="open-recent"
        on={onOpenRecent}
        style={{ ...row, padding: 11 }}
      >
        <Glyph name="History" color={c.ink} />
      </Tap>
      <Tap
        accessibilityLabel={settingsLabel}
        testID="open-settings"
        on={onOpenSettings}
        style={{ padding: 11, marginRight: -10 }}
      >
        <Glyph name="Settings" color={c.ink} />
      </Tap>
    </View>
  );
}

function SearchSection({
  banner,
  search,
}: {
  readonly banner?: LibraryScreenProps["banner"];
  readonly search: LibraryScreenProps["search"];
}) {
  const c = useColors();
  return (
    <>
      {banner && (
        <View style={{ gap: 4, marginBottom: 16 }}>
          <Label font="brand">{banner.title}</Label>
          <Label muted>{banner.subtitle}</Label>
        </View>
      )}
      <TextField
        placeholder={search.placeholder}
        onChangeText={search.onQueryChange}
        marginBottom={12}
        leading={<Glyph name="Search" />}
        trailing={
          <Tap
            accessibilityLabel={search.filtersLabel}
            testID="open-filters"
            on={search.onOpenFilters}
            style={{ padding: 14 }}
          >
            <Glyph
              name="SlidersHorizontal"
              color={search.filtered ? c.blue : c.secondary}
            />
          </Tap>
        }
      />
      {search.submitLabel && search.onSubmit && (
        <Action
          variant="primary"
          label={search.submitLabel}
          on={search.onSubmit}
        />
      )}
      {search.filtered && search.activeFilterLabel && (
        <Action
          icon="X"
          label={search.activeFilterLabel}
          on={search.onClearFilters}
        />
      )}
    </>
  );
}

export function LibraryScreen({
  brandTitle,
  scrollKey,
  bottomPadding,
  headerActions,
  banner,
  attention,
  search,
  favorites,
  list,
  emptyState,
}: LibraryScreenProps) {
  const safe = useSafeAreaInsets();
  const c = useColors();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.paper,
        paddingTop: safe.top,
        paddingLeft: safe.left,
        paddingRight: safe.right,
      }}
    >
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Header brandTitle={brandTitle} {...headerActions} />
        <SearchSection key={scrollKey} banner={banner} search={search} />
        {attention && (
          <Tap
            on={attention.onPress}
            style={{
              ...row,
              backgroundColor: c.selected,
              paddingHorizontal: 14,
              paddingVertical: 12,
              minHeight: 48,
              borderRadius: 14,
              marginBottom: 12,
            }}
          >
            <Glyph name="ScanLine" color={c.blue} />
            <Label grow color={c.blue} style={{ fontWeight: "600" }}>
              {attention.title}
            </Label>
            <Glyph name="ChevronRight" size={18} color={c.blue} />
          </Tap>
        )}
      </View>
      {list.items.length ? (
        <MaterialControl
          key={scrollKey}
          style={{ flex: 1, marginHorizontal: 20 }}
          model={{
            kind: "list",
            bottom: bottomPadding + safe.bottom,
            heading: list.heading,
            sort: list.sort?.label,
            favoritesTitle: favorites?.title,
            favorites:
              favorites?.items.map(({ key, title, badge, avatarText }) => ({
                key,
                title,
                badge,
                initials: avatarText,
              })) ?? [],
            rows: list.items.map((item) => ({
              key: item.key,
              title: item.title,
              subtitle: item.subtitle,
              testID: item.testID,
              initials: item.avatarText,
              star: item.trailingAccent ?? false,
              actions: item.actions?.map((action) => action.label) ?? [],
            })),
          }}
          onAction={({ nativeEvent: { action, key } }) => {
            if (action === "sort") {
              return list.sort?.onPress();
            }
            if (action === "favorite") {
              return favorites?.items
                .find((item) => item.key === key)
                ?.onPress();
            }
            const item = list.items.find((row) => row.key === key);
            if (action === "open") {
              item?.onPress();
            } else if (action.startsWith("action:")) {
              item?.actions?.[Number(action.slice(7))]?.onPress();
            }
          }}
        />
      ) : (
        <View style={{ paddingHorizontal: 20 }}>
          {list.showHeadingWhenEmpty && (
            <Label font="heading">{list.heading}</Label>
          )}
          {emptyState ? (
            <View style={{ padding: 24, alignItems: "center" }}>
              <Label muted>{emptyState.message}</Label>
              {emptyState.clearLabel && emptyState.onClear && (
                <Action
                  variant="primary"
                  label={emptyState.clearLabel}
                  on={emptyState.onClear}
                />
              )}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}
