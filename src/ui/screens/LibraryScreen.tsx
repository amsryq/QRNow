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
    recentCount: number;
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
    add?: {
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
  recentCount,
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
        on={onOpenRecent}
        style={{ ...row, padding: 11 }}
      >
        <Glyph name="History" color={c.ink} />
        {recentCount > 0 && <Label color={c.blue}>{String(recentCount)}</Label>}
      </Tap>
      <Tap
        accessibilityLabel={messages.settings.title}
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
        <>
          <Label font="heading">{banner.title}</Label>
          <Label muted>{banner.subtitle}</Label>
        </>
      )}
      <TextField
        placeholder={search.placeholder}
        onChangeText={search.onQueryChange}
        marginBottom={24}
        leading={<Glyph name="Search" />}
        trailing={
          <Tap
            accessibilityLabel={messages.sheets.titles.filters}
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
    list.items.length > 0 ||
    Boolean(list.add) ||
    (!hasFavorites && list.showHeadingWhenEmpty);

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
            {attention && (
              <Action
                variant="primary"
                icon="History"
                label={attention.title}
                on={attention.onPress}
              />
            )}
            <SearchSection banner={banner} search={search} />
            {favorites && hasFavorites && (
              <TileShelf title={favorites.title} items={favorites.items} />
            )}
            {showListHeading && (
              <View style={{ ...row, minHeight: 44 }}>
                <Label grow font="heading">
                  {list.heading}
                </Label>
                {list.sort && (
                  <Tap on={list.sort.onPress} style={{ ...row, minHeight: 44 }}>
                    <Glyph name="ArrowDownUp" size={16} />
                    <Label muted font="meta">
                      {list.sort.label}
                    </Label>
                  </Tap>
                )}
                {list.add && (
                  <Tap
                    on={list.add.onPress}
                    style={{ ...row, minHeight: 44, gap: 4 }}
                  >
                    <Glyph name="Plus" size={16} color={c.blue} />
                    <Label color={c.blue} font="meta">
                      {list.add.label}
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

