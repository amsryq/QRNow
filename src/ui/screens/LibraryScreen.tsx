import { ActivityIndicator, FlatList, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WordmarkLight from "../../assets/ui/Wordmark.svg";
import WordmarkDark from "../../assets/ui/WordmarkDark.svg";
import { useTheme } from "../../theme/ThemeProvider";
import { EmptyState } from "../primitives/EmptyState";
import type { EmptyStateProps } from "../primitives/EmptyState";
import { MaterialControl } from "../primitives/MaterialControl";
import type { EntityRowData, TileItemData } from "../primitives/Collection";
import {
  Avatar,
  Button,
  IconButton,
  Glyph,
  Label,
  Tap,
  row,
  useColors,
} from "../primitives/kit";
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
    readonly clearFiltersLabel: string;
    readonly activeFilterLabel?: string;
    readonly onOpenFilters: () => void;
    readonly onClearFilters: () => void;
    readonly nearby?: { label: string; onPress: () => void };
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
    readonly directory?: boolean;
    readonly toggle?: {label: string; onPress: () => void};
    readonly loading?: boolean;
    readonly more?: { label: string; onPress: () => void };
    readonly sort?: {
      readonly label: string;
      readonly onPress: () => void;
    };
  };
  readonly emptyState?: EmptyStateProps;
};

function Header({
  brandTitle,
  recentLabel,
  settingsLabel,
  onOpenRecent,
  onOpenSettings,
}: LibraryScreenProps["headerActions"] & { readonly brandTitle: string }) {
  const Wordmark = useTheme().dark ? WordmarkDark : WordmarkLight;
  return (
    <View style={{ ...row, gap: 9, marginBottom: 14 }}>
      <View accessible accessibilityRole="header" accessibilityLabel={brandTitle} style={{ flex: 1 }}>
        <Wordmark width={118} height={28} />
      </View>
      <IconButton
        icon="History"
        label={recentLabel}
        testID="open-recent"
        on={onOpenRecent}
      />
      <IconButton
        icon="Settings"
        label={settingsLabel}
        testID="open-settings"
        on={onOpenSettings}
      />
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
        onSubmit={search.onSubmit}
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
              color={search.activeFilterLabel ? c.blue : c.secondary}
            />
          </Tap>
        }
      />
      {search.activeFilterLabel ? (
        <Tap
          testID="clear-filters"
          accessibilityLabel={search.clearFiltersLabel + ", " + search.activeFilterLabel}
          on={search.onClearFilters}
          style={{
            ...row,
            alignSelf: "flex-start",
            maxWidth: "100%",
            minHeight: 48,
            marginBottom: 8,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 24,
            backgroundColor: c.selected,
          }}
        >
          <Label font="item" color={c.blue}>{search.activeFilterLabel}</Label>
          <Glyph name="X" size={18} color={c.blue} />
        </Tap>
      ) : null}
      {search.submitLabel && search.onSubmit && (
        <View style={row}>
          <View style={{flex:1}}><Button label={search.submitLabel} on={search.onSubmit} /></View>
          {search.nearby && <View style={{flex:1}}><Button variant="secondary" icon="Compass" label={search.nearby.label} on={search.nearby.onPress} /></View>}
        </View>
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
      {list.directory && list.items.length ? (
        <FlatList
          key={scrollKey}
          style={{ flex: 1, marginBottom: 84 + safe.bottom }}
          data={list.items}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 8,
            gap: 2,
          }}
          ListHeaderComponent={
            <View style={row}>
              <Label font="heading" grow style={{ paddingVertical: 12 }}>{list.heading}</Label>
              {list.toggle && !list.loading && <Tap on={list.toggle.onPress} style={{...row, minHeight:48, gap:6}}>
                <Glyph name="Compass" size={16} color={c.blue} />
                <Label color={c.blue} font="item">{list.toggle.label}</Label>
              </Tap>}
            </View>
          }
          renderItem={({ item, index }) => (
            <Tap
              on={item.onPress}
              style={{
                ...row,
                gap: 12,
                padding: 14,
                borderTopLeftRadius: index === 0 ? 20 : 4,
                borderTopRightRadius: index === 0 ? 20 : 4,
                borderBottomLeftRadius: index === list.items.length - 1 ? 20 : 4,
                borderBottomRightRadius: index === list.items.length - 1 ? 20 : 4,
                backgroundColor: c.surface,
              }}
            >
              <Avatar label={item.avatarText} />
              <View style={{ flex: 1, gap: 3 }}>
                <Label font="item">{item.title}</Label>
                {item.subtitle ? (
                  <Label muted font="meta">
                    {item.subtitle}
                  </Label>
                ) : null}
              </View>
              {item.distance ? <Label font="meta" color={c.blue} style={{fontVariant:["tabular-nums"]}}>{item.distance}</Label> :
                <Glyph name="ChevronRight" size={18} color={c.secondary} />}
            </Tap>
          )}
          ListFooterComponent={
            list.loading ? (
              <ActivityIndicator color={c.blue} style={{ padding: 20 }} />
            ) : list.more ? (
              <Button
                variant="ghost"
                label={list.more.label}
                on={list.more.onPress}
              />
            ) : undefined
          }
        />
      ) : list.items.length ? (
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
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 20,
            paddingBottom: bottomPadding + safe.bottom,
          }}
        >
          {list.loading && <ActivityIndicator size="large" color={c.blue} />}
          {emptyState && <EmptyState {...emptyState} />}
        </ScrollView>
      )}
    </View>
  );
}
