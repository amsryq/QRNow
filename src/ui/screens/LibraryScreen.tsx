import {
  useSafeAreaInsets,
  Image,
  View,
  ScrollView,
  ScrollViewContent,
} from "nitro-ui-renderer";
import {
  Action,
  FloatingButton,
  Glyph,
  Label,
  Tap,
  row,
  useColors,
} from "../primitives/kit";
import { TextField } from "../primitives/TextField";
import { EntityList, TileShelf } from "../primitives/Collection";
import type { EntityRowData, TileItemData } from "../primitives/Collection";
import mark from "../../assets/ui/Mark.svg";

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
  floatingAdd?: {
    onPress: () => void;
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
  return (
    <View layout={{ ...row, gap: 9, marginBottom: 14 }}>
      <Image image={mark} layout={{ width: 28, height: 28 }} />
      <Label grow font="brand">
        {brandTitle}
      </Label>
      {addLabel && onAdd && (
        <Tap on={onAdd} layout={{ ...row, minHeight: 44 }}>
          <Label color={c.blue} font="item">
            {addLabel}
          </Label>
        </Tap>
      )}
      <Tap on={onOpenRecent} layout={{ ...row, padding: 11 }}>
        <Glyph name="History" color={c.ink} />
        {recentCount > 0 && <Label color={c.blue}>{String(recentCount)}</Label>}
      </Tap>
      <Tap
        on={onOpenSettings}
        layout={{ padding: 11, marginRight: -10 }}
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
          <Tap on={search.onOpenFilters} layout={{ padding: 14 }}>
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
  search,
  favorites,
  list,
  emptyState,
  floatingAdd,
}: LibraryScreenProps) {
  const safe = useSafeAreaInsets();
  const c = useColors();
  const hasFavorites = Boolean(favorites && favorites.items.length > 0);
  const showListHeading =
    list.items.length > 0 || (!hasFavorites && list.showHeadingWhenEmpty);

  return (
    <View
      layout={{
        flex: 1,
        paddingTop: safe.top,
        paddingLeft: safe.left,
        paddingRight: safe.right,
      }}
      style={{ background: c.paper }}
    >
      <View layout={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Header brandTitle={brandTitle} {...headerActions} />
      </View>
      <ScrollView key={scrollKey} contentInsetAdjustmentBehavior="never">
        <ScrollViewContent
          layout={{
            paddingHorizontal: 20,
            paddingBottom: safe.bottom + bottomPadding,
          }}
        >
          <SearchSection banner={banner} search={search} />
          {favorites && hasFavorites && (
            <TileShelf title={favorites.title} items={favorites.items} />
          )}
          {showListHeading && (
            <View layout={{ ...row, minHeight: 44 }}>
              <Label grow font="heading">
                {list.heading}
              </Label>
              {list.sort && (
                <Tap
                  on={list.sort.onPress}
                  layout={{ ...row, minHeight: 44 }}
                >
                  <Glyph name="ArrowDownUp" size={16} />
                  <Label muted font="meta">
                    {list.sort.label}
                  </Label>
                </Tap>
              )}
            </View>
          )}
          <EntityList items={list.items} />
          {emptyState && (
            <View layout={{ padding: 24, alignItems: "center" }}>
              <Label muted>{emptyState.message}</Label>
              {emptyState.clearLabel && emptyState.onClear && (
                <Action
                  variant="primary"
                  label={emptyState.clearLabel}
                  on={emptyState.onClear}
                />
              )}
            </View>
          )}
        </ScrollViewContent>
      </ScrollView>
      {floatingAdd && (
        <FloatingButton
          icon="Plus"
          on={floatingAdd.onPress}
          right={16 + safe.right}
          bottom={14 + safe.bottom}
        />
      )}
    </View>
  );
}
