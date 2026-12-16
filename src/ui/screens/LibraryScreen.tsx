import { FlatList, View } from "react-native";
import type { ListRenderItemInfo } from "react-native";
import { useCallback } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space } from "../../theme/tokens";
import { useMessages } from "../../theme/Localization";
import { Action, Glyph, Label, Tap, useColors } from "../primitives/kit";
import { row } from "../primitives/kitSupport";
import { TextField } from "../primitives/TextField";
import { EntityRow, TileShelf } from "../primitives/Collection";
import type { EntityRowData, TileItemData } from "../primitives/Collection";
import Mark from "../../assets/ui/Mark.svg";

export type LibraryScreenProps = {
  brandTitle: string;
  scrollKey: number;
  bottomPadding: number;
  headerActions: {
    addLabel?: string;
    onAdd?: () => void;
    onOpenRecent: () => void;
    onOpenSettings: () => void;
  };
  banner?: {
    title: string;
    subtitle: string;
  };
  attention?: {
    title: string;
    onPress: () => void;
  };
  search: {
    placeholder: string;
    onQueryChange: (text: string) => void;
    filtered: boolean;
    activeFilterLabel?: string;
    onOpenFilters: () => void;
    onClearFilters: () => void;
    submitLabel?: string;
    onSubmit?: () => void;
  };
  favorites?: {
    title: string;
    items: Array<TileItemData>;
  };
  list: {
    heading: string;
    items: Array<EntityRowData>;
    showHeadingWhenEmpty?: boolean;
    sort?: {
      label: string;
      onPress: () => void;
    };
  };
  emptyState?: {
    message: string;
    clearLabel?: string;
    onClear?: () => void;
  };
};

function Header({
  brandTitle,

  addLabel,
  onAdd,
  onOpenRecent,
  onOpenSettings,
}: LibraryScreenProps["headerActions"] & { brandTitle: string }) {
  const c = useColors();
  const messages = useMessages();
  return (
    <View style={{ ...row, gap: 9, marginBottom: 14 }}>
      <Mark width={28} height={28} />
      <Label grow font="brand">
        {brandTitle}
      </Label>
      {addLabel && onAdd && (
        <Tap on={onAdd} style={{ ...row, minHeight: 44 }}>
          <Label color={c.blue} font="item">
            {addLabel}
          </Label>
        </Tap>
      )}
      <Tap
        accessibilityLabel={messages.sheets.titles.recent}
        testID="open-recent"
        on={onOpenRecent}
        style={{ ...row, padding: 11 }}
      >
        <Glyph name="History" color={c.ink} />
      </Tap>
      <Tap
        accessibilityLabel={messages.settings.title}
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
  banner?: LibraryScreenProps["banner"];
  search: LibraryScreenProps["search"];
}) {
  const c = useColors();
  const messages = useMessages();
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
            accessibilityLabel={messages.sheets.titles.filters}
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
  item: EntityRowData;
  index: number;
  count: number;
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
