import { useCallback } from "react";
import { FlatList, View } from "react-native";
import type { ListRenderItemInfo } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Mark from "../../assets/ui/Mark.svg";
import { space } from "../../theme/tokens";
import { EntityRow, TileShelf } from "../primitives/Collection";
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

function LibraryRow({
  item,
  index,
  count,
}: {
  readonly item: EntityRowData;
  readonly index: number;
  readonly count: number;
}) {
  return (
    <View
      style={{
        marginTop: index === 0 ? 8 : space.seam,
        overflow: "hidden",
        borderTopLeftRadius: index === 0 ? space.corner : 0,
        borderTopRightRadius: index === 0 ? space.corner : 0,
        borderBottomLeftRadius: index === count - 1 ? space.corner : 0,
        borderBottomRightRadius: index === count - 1 ? space.corner : 0,
      }}
    >
      <EntityRow item={item} />
    </View>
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
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<EntityRowData>) => (
      <LibraryRow item={item} index={index} count={list.items.length} />
    ),
    [list.items.length],
  );
  const hasFavorites = Boolean(favorites && favorites.items.length > 0);
  const showListHeading =
    list.items.length > 0 || (!hasFavorites && list.showHeadingWhenEmpty);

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
      </View>
      <FlatList
        key={scrollKey}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: bottomPadding + safe.bottom,
        }}
        data={list.items}
        renderItem={renderItem}
        ListHeaderComponent={
          <>
            <SearchSection banner={banner} search={search} />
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
            {favorites && hasFavorites && (
              <TileShelf title={favorites.title} items={favorites.items} />
            )}
            {showListHeading && (
              <View style={{ ...row, minHeight: 44 }}>
                <Label grow font="heading">
                  {list.heading}
                </Label>
                {list.sort && (
                  <Tap
                    testID="open-sort"
                    on={list.sort.onPress}
                    style={{ ...row, minHeight: 44 }}
                  >
                    <Glyph name="ArrowDownUp" size={16} />
                    <Label muted font="meta">
                      {list.sort.label}
                    </Label>
                  </Tap>
                )}
              </View>
            )}
          </>
        }
        ListEmptyComponent={
          emptyState ? (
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
          ) : undefined
        }
      />
    </View>
  );
}
