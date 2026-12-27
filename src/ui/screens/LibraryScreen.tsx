import { useContext, useLayoutEffect, useRef, useState } from "react";
import {
  ScrollView,
  ScrollViewContent,
  View,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { Corner, ViewRef } from "nitro-ui-renderer";
import WordmarkLight from "../../assets/ui/Wordmark.svg.qrnow";
import WordmarkDark from "../../assets/ui/WordmarkDark.svg.qrnow";
import { useTheme } from "../../theme/ThemeProvider";
import { Dialog } from "../primitives/Dialog";
import { EmptyState } from "../primitives/EmptyState";
import type { EmptyStateProps } from "../primitives/EmptyState";
import { ReducedMotion } from "../primitives/MotionPreference";
import type { EntityRowData, TileItemData } from "../primitives/Collection";
import {
  Avatar,
  Button,
  Glyph,
  IconButton,
  Label,
  ListGroup,
  ListRow,
  Spinner,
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
    readonly query: string;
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
    readonly toggle?: { label: string; onPress: () => void };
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
  recentLabel,
  settingsLabel,
  onOpenRecent,
  onOpenSettings,
}: LibraryScreenProps["headerActions"]) {
  const Wordmark = useTheme().dark ? WordmarkDark : WordmarkLight;
  return (
    <View layout={{ ...row, gap: 9, marginBottom: 14 }}>
      <View layout={{ flex: 1 }}>
        <Wordmark width={118} height={28} />
      </View>
      <IconButton
        icon="History"
        label={recentLabel}
        on={onOpenRecent}
        testID="open-recent"
      />
      <IconButton
        icon="Settings"
        label={settingsLabel}
        on={onOpenSettings}
        testID="open-settings"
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
        <View layout={{ gap: 4, marginBottom: 16 }}>
          <Label font="brand">{banner.title}</Label>
          <Label muted>{banner.subtitle}</Label>
        </View>
      )}
      <TextField
        value={search.query}
        placeholder={search.placeholder}
        onSubmit={search.onSubmit}
        onChangeText={search.onQueryChange}
        marginBottom={12}
        leading={<Glyph name="Search" />}
        trailing={
          <Tap
            on={search.onOpenFilters}
            label={search.filtersLabel}
            testID="open-filters"
            layout={{ padding: 14 }}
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
          on={search.onClearFilters}
          label={`${search.clearFiltersLabel}, ${search.activeFilterLabel}`}
          testID="clear-filters"
          layout={{
            ...row,
            alignSelf: "flex-start",
            maxWidth: "100%",
            minHeight: 48,
            marginBottom: 8,
            paddingHorizontal: 16,
            paddingVertical: 10,
          }}
          style={{
            cornerRadius: 24,
            background: c.selected,
          }}
        >
          <Label font="item" color={c.blue}>
            {search.activeFilterLabel}
          </Label>
          <Glyph name="X" size={18} color={c.blue} />
        </Tap>
      ) : null}
      {search.submitLabel && search.onSubmit && (
        <View layout={row}>
          <View layout={{ flex: 1 }}>
            <Button label={search.submitLabel} on={search.onSubmit} />
          </View>
          {search.nearby && (
            <View layout={{ flex: 1 }}>
              <Button
                variant="secondary"
                icon="Compass"
                label={search.nearby.label}
                on={search.nearby.onPress}
              />
            </View>
          )}
        </View>
      )}
    </>
  );
}

function directoryRowCorners(
  index: number,
  total: number,
): { cornerRadius: number; maskedCorners?: Array<Corner> } {
  const isFirst = index === 0;
  const isLast = index === total - 1;
  if (isFirst && isLast) {
    return { cornerRadius: 20 };
  }
  if (isFirst) {
    return { cornerRadius: 20, maskedCorners: ["topLeft", "topRight"] };
  }
  if (isLast) {
    return { cornerRadius: 20, maskedCorners: ["bottomLeft", "bottomRight"] };
  }
  return { cornerRadius: 4 };
}

export function LibraryScreen({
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
  const { dark, colors: c } = useTheme();
  const reduced = useContext(ReducedMotion);
  const [menuItem, setMenuItem] = useState<EntityRowData>();
  const listAnimRef = useRef<ViewRef>(null);
  const lastScrollKeyRef = useRef(scrollKey);
  const onContainer = dark ? "#B6CDFF" : "#123F9D";

  useLayoutEffect(() => {
    const previous = lastScrollKeyRef.current;
    lastScrollKeyRef.current = scrollKey;
    const node = listAnimRef.current;
    if (!node || reduced || previous === scrollKey) {
      return;
    }
    node.opacity = 0.65;
    node.setTranslation(0, 14, 0);
    node
      .animateSpring(0.34, 0.74, () => {
        node.opacity = 1;
        node.setTranslation(0, 0, 0);
      })
      .startAnimation();
  }, [scrollKey, reduced]);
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
        <Header {...headerActions} />
        <SearchSection key={scrollKey} banner={banner} search={search} />
        {attention && (
          <Tap
            on={attention.onPress}
            layout={{
              ...row,
              paddingHorizontal: 14,
              paddingVertical: 12,
              minHeight: 48,
              marginBottom: 12,
            }}
            style={{
              background: c.selected,
              cornerRadius: 14,
            }}
          >
            <Glyph name="ScanLine" color={c.blue} />
            <Label grow color={c.blue} weight="semibold">
              {attention.title}
            </Label>
            <Glyph name="ChevronRight" size={18} color={c.blue} />
          </Tap>
        )}
      </View>
      {list.directory && list.items.length ? (
        <ScrollView
          key={scrollKey}
          contentInsetAdjustmentBehavior="never"
          layout={{ flex: 1, marginBottom: 84 + safe.bottom }}
        >
          <ScrollViewContent
            layout={{
              paddingHorizontal: 20,
              paddingBottom: 8,
              gap: 2,
            }}
          >
            <View layout={row}>
              <Label font="heading" grow layout={{ paddingVertical: 12 }}>
                {list.heading}
              </Label>
              {list.toggle && !list.loading && (
                <Tap
                  on={list.toggle.onPress}
                  layout={{ ...row, minHeight: 48, gap: 6 }}
                >
                  <Glyph name="Compass" size={16} color={c.blue} />
                  <Label color={c.blue} font="item">
                    {list.toggle.label}
                  </Label>
                </Tap>
              )}
            </View>
            {list.items.map((item, index) => (
              <Tap
                key={item.key}
                feedback="row"
                on={item.onPress}
                layout={{
                  ...row,
                  gap: 12,
                  padding: 14,
                }}
                style={{
                  ...directoryRowCorners(index, list.items.length),
                  background: c.surface,
                }}
              >
                <Avatar label={item.avatarText} />
                <View layout={{ flex: 1, gap: 3 }}>
                  <Label font="item">{item.title}</Label>
                  {item.subtitle ? (
                    <Label muted font="meta">
                      {item.subtitle}
                    </Label>
                  ) : null}
                </View>
                {item.distance ? (
                  <Label font="meta" color={c.blue}>
                    {item.distance}
                  </Label>
                ) : (
                  <Glyph name="ChevronRight" size={18} color={c.secondary} />
                )}
              </Tap>
            ))}
            {list.loading ? (
              <Spinner color={c.blue} layout={{ padding: 20 }} />
            ) : list.more ? (
              <Button
                variant="ghost"
                label={list.more.label}
                on={list.more.onPress}
              />
            ) : null}
          </ScrollViewContent>
        </ScrollView>
      ) : list.items.length ? (
        <ScrollView
          key={scrollKey}
          contentInsetAdjustmentBehavior="never"
          layout={{ flex: 1 }}
        >
          <ScrollViewContent
            ref={listAnimRef}
            layout={{
              paddingHorizontal: 20,
              paddingBottom: bottomPadding + safe.bottom,
              gap: 2,
            }}
          >
            {favorites && favorites.items.length > 0 && (
              <View layout={{ marginBottom: 4 }}>
                <Label font="heading" layout={{ paddingTop: 4, paddingBottom: 8 }}>
                  {favorites.title}
                </Label>
                <ScrollView
                  showsHorizontalScrollIndicator={false}
                  contentInsetAdjustmentBehavior="never"
                  layout={{ flex: 0, flexDirection: "row", marginHorizontal: -20 }}
                >
                  <ScrollViewContent
                    layout={{
                      width:
                        40 +
                        favorites.items.length * 180 +
                        Math.max(0, favorites.items.length - 1) * 10,
                      flexDirection: "row",
                      flexShrink: 0,
                      paddingHorizontal: 20,
                      paddingVertical: 4,
                      gap: 10,
                    }}
                  >
                    {favorites.items.map((tile) => (
                      <Tap
                        key={tile.key}
                        feedback="tile"
                        on={tile.onPress}
                        layout={{
                          width: 180,
                          minHeight: 100,
                          padding: 16,
                          justifyContent: "space-between",
                          gap: 10,
                        }}
                        style={{
                          cornerRadius: 22,
                          background: c.selected,
                        }}
                      >
                        <View layout={row}>
                          {tile.avatarText ? (
                            <Label font="copy" grow color={onContainer} weight="semibold">
                              {tile.avatarText}
                            </Label>
                          ) : (
                            <View layout={{ flex: 1 }}>
                              <Glyph
                                name={tile.avatarIcon ?? "Bookmark"}
                                size={18}
                                color={onContainer}
                              />
                            </View>
                          )}
                          {tile.badge ? (
                            <Label font="meta" color={onContainer} weight="semibold">
                              {tile.badge}
                            </Label>
                          ) : (
                            <Glyph name="Star" size={18} color={onContainer} />
                          )}
                        </View>
                        <Label font="item" lines={2} color={onContainer} weight="semibold">
                          {tile.title}
                        </Label>
                      </Tap>
                    ))}
                  </ScrollViewContent>
                </ScrollView>
              </View>
            )}
            <View layout={{ ...row, minHeight: 48 }}>
              <Label font="heading" grow>
                {list.heading}
              </Label>
              {list.sort && (
                <Tap
                  feedback="pill"
                  on={list.sort.onPress}
                  label={list.sort.label}
                  testID="open-sort"
                  layout={{ ...row, minHeight: 48, gap: 6, paddingHorizontal: 6 }}
                >
                  <Glyph name="ArrowDownUp" size={16} color={c.secondary} />
                  <Label font="copy" color={c.secondary} weight="medium">
                    {list.sort.label}
                  </Label>
                </Tap>
              )}
            </View>
            {list.items.map((item, index) => (
              <Tap
                key={item.key}
                feedback="row"
                testID={item.testID}
                on={item.onPress}
                onLongPress={
                  item.actions?.length ? () => setMenuItem(item) : undefined
                }
                layout={{
                  ...row,
                  gap: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  minHeight: 68,
                }}
                style={{
                  ...directoryRowCorners(index, list.items.length),
                  background: c.surface,
                }}
              >
                <Avatar
                  size={42}
                  radius={21}
                  icon={item.avatarIcon}
                  label={item.avatarText}
                  background={c.selected}
                  color={onContainer}
                />
                <View layout={{ flex: 1, gap: 2 }}>
                  <Label font="item" lines={1}>
                    {item.title}
                  </Label>
                  {item.subtitle ? (
                    <Label muted font="meta" lines={1}>
                      {item.subtitle}
                    </Label>
                  ) : null}
                </View>
                <Glyph
                  name={item.trailingAccent ? "Star" : "ChevronRight"}
                  size={19}
                  color={item.trailingAccent ? onContainer : c.secondary}
                />
              </Tap>
            ))}
          </ScrollViewContent>
        </ScrollView>
      ) : list.loading || emptyState ? (
        <ScrollView contentInsetAdjustmentBehavior="never" layout={{ flex: 1 }}>
          <ScrollViewContent
            layout={{
              flexGrow: 1,
              justifyContent: "center",
              paddingHorizontal: 20,
              paddingBottom: bottomPadding + safe.bottom,
            }}
          >
            {list.loading && (
              <Spinner size="large" color={c.blue} layout={{ padding: 20 }} />
            )}
            {emptyState && <EmptyState {...emptyState} />}
          </ScrollViewContent>
        </ScrollView>
      ) : (
        <View layout={{ flex: 1 }} />
      )}
      {menuItem?.actions?.length ? (
        <Dialog
          title={menuItem.title}
          icon="EllipsisVertical"
          onDismiss={() => setMenuItem(undefined)}
        >
          <ListGroup>
            {menuItem.actions.map((action) => (
              <ListRow
                key={action.label}
                label={action.label}
                on={() => {
                  setMenuItem(undefined);
                  action.onPress();
                }}
              />
            ))}
          </ListGroup>
        </Dialog>
      ) : null}
    </View>
  );
}
