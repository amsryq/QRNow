import { useContext, useLayoutEffect, useRef } from "react";
import {
  ScrollView,
  ScrollViewContent,
  View,
  useKeyboardInset,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import WordmarkLight from "../../assets/ui/Wordmark.svg.qrnow";
import WordmarkDark from "../../assets/ui/WordmarkDark.svg.qrnow";
import { spring, springs } from "../../theme/motion";
import { useTheme } from "../../theme/ThemeProvider";
import { radii, shape, space, spacing } from "../../theme/tokens";
import { MenuListRow } from "../primitives/MenuListRow";
import type { EntityRowData, TileItemData } from "../primitives/Collection";
import { EmptyState } from "../primitives/EmptyState";
import type { EmptyStateProps } from "../primitives/EmptyState";
import { ReducedMotion } from "../primitives/MotionPreference";
import {
  Avatar,
  Button,
  Glyph,
  IconButtonGroup,
  Label,
  ListGroup,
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
    <View layout={{ ...row, gap: spacing.md, marginBottom: 14 }}>
      <View layout={{ flex: 1 }}>
        <Wordmark width={118} height={28} />
      </View>
      <IconButtonGroup
        items={[
          {
            icon: "History",
            label: recentLabel,
            testID: "open-recent",
            on: onOpenRecent,
          },
          {
            icon: "Settings",
            label: settingsLabel,
            testID: "open-settings",
            on: onOpenSettings,
          },
        ]}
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
        <View layout={{ gap: spacing.xs, marginBottom: spacing.lg }}>
          <Label font="headlineSmallEmphasized">{banner.title}</Label>
          <Label muted>{banner.subtitle}</Label>
        </View>
      )}
      <TextField
        value={search.query}
        placeholder={search.placeholder}
        onSubmit={search.onSubmit}
        onChangeText={search.onQueryChange}
        marginBottom={spacing.md}
        style={{ cornerRadius: shape.full }}
        leading={<Glyph name="Search" color={c.onSurfaceVariant} />}
        trailing={
          <Tap
            feedback="pill"
            on={search.onOpenFilters}
            label={search.filtersLabel}
            testID="open-filters"
            layout={{
              width: 48,
              height: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
            style={{ cornerRadius: 24 }}
          >
            <Glyph
              name="SlidersHorizontal"
              color={search.activeFilterLabel ? c.primary : c.onSurfaceVariant}
            />
          </Tap>
        }
      />
      {search.activeFilterLabel ? (
        <Tap
          feedback="pill"
          stateLayerColor={c.onSecondaryContainer}
          on={search.onClearFilters}
          label={`${search.clearFiltersLabel}, ${search.activeFilterLabel}`}
          testID="clear-filters"
          layout={{
            ...row,
            alignSelf: "flex-start",
            maxWidth: "100%",
            minHeight: 48,
            marginBottom: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingVertical: 10,
          }}
          style={{
            cornerRadius: shape.full,
            background: c.secondaryContainer,
          }}
        >
          <Label font="labelLargeEmphasized" color={c.onSecondaryContainer}>
            {search.activeFilterLabel}
          </Label>
          <Glyph name="X" size={18} color={c.onSecondaryContainer} />
        </Tap>
      ) : null}
      {search.submitLabel && search.onSubmit && (
        <View layout={{ ...row, gap: spacing.sm }}>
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
  const keyboardInset = useKeyboardInset();
  const { colors: c } = useTheme();
  const reduced = useContext(ReducedMotion);
  const listAnimRef = useRef<ViewRef>(null);
  const lastScrollKeyRef = useRef(scrollKey);

  useLayoutEffect(() => {
    const previous = lastScrollKeyRef.current;
    lastScrollKeyRef.current = scrollKey;
    const node = listAnimRef.current;
    if (!node || reduced || previous === scrollKey) {
      return;
    }
    node.opacity = 0.65;
    node.setTranslation(0, 14, 0);
    const anim = spring(node, springs.defaultSpatial, false, () => {
      node.opacity = 1;
      node.setTranslation(0, 0, 0);
    });
    return () => anim?.stopAnimation(true);
  }, [scrollKey, reduced]);

  return (
    <View
      layout={{
        flex: 1,
        paddingTop: safe.top,
        paddingLeft: safe.left,
        paddingRight: safe.right,
      }}
      style={{ background: c.surface }}
    >
      <View layout={{ paddingHorizontal: space.screen, paddingTop: spacing.md }}>
        <Header {...headerActions} />
        <SearchSection key={scrollKey} banner={banner} search={search} />
        {attention && (
          <Tap
            feedback="row"
            stateLayerColor={c.onPrimaryContainer}
            on={attention.onPress}
            layout={{
              ...row,
              paddingHorizontal: 14,
              paddingVertical: spacing.md,
              minHeight: 48,
              marginBottom: spacing.md,
            }}
            style={{
              background: c.primaryContainer,
              cornerRadius: shape.large,
            }}
          >
            <Glyph name="ScanLine" color={c.onPrimaryContainer} />
            <Label grow color={c.onPrimaryContainer} weight="semibold">
              {attention.title}
            </Label>
            <Glyph name="ChevronRight" size={18} color={c.onPrimaryContainer} />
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
              paddingHorizontal: space.screen,
              paddingBottom: spacing.sm,
            }}
          >
            <View layout={row}>
              <Label
                font="titleMediumEmphasized"
                grow
                layout={{ paddingVertical: spacing.md }}
              >
                {list.heading}
              </Label>
              {list.toggle && !list.loading && (
                <Tap
                  feedback="pill"
                  on={list.toggle.onPress}
                  layout={{
                    ...row,
                    minHeight: 48,
                    gap: 6,
                    paddingHorizontal: spacing.sm,
                  }}
                  style={{ cornerRadius: shape.full }}
                >
                  <Glyph name="Compass" size={16} color={c.primary} />
                  <Label color={c.primary} font="labelLargeEmphasized">
                    {list.toggle.label}
                  </Label>
                </Tap>
              )}
            </View>
            <ListGroup>
              {list.items.map((item) => (
                <MenuListRow key={item.key} item={item}>
                  <Avatar label={item.avatarText} />
                  <View layout={{ flex: 1, gap: 3 }}>
                    <Label font="bodyLarge">{item.title}</Label>
                    {item.subtitle ? (
                      <Label muted font="bodySmall">
                        {item.subtitle}
                      </Label>
                    ) : null}
                  </View>
                  {item.distance ? (
                    <Label font="labelMedium" color={c.primary}>
                      {item.distance}
                    </Label>
                  ) : (
                    <Glyph
                      name="ChevronRight"
                      size={18}
                      color={c.onSurfaceVariant}
                    />
                  )}
                </MenuListRow>
              ))}
            </ListGroup>
            {list.loading ? (
              <Spinner color={c.primary} layout={{ padding: spacing.xl }} />
            ) : list.more ? (
              <View layout={{ marginTop: spacing.sm }}>
                <Button
                  variant="ghost"
                  label={list.more.label}
                  on={list.more.onPress}
                />
              </View>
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
              paddingHorizontal: space.screen,
              paddingBottom: bottomPadding + safe.bottom,
            }}
          >
            {favorites && favorites.items.length > 0 && (
              <View layout={{ marginBottom: spacing.xs }}>
                <Label
                  font="titleMediumEmphasized"
                  layout={{ paddingTop: spacing.xs, paddingBottom: spacing.sm }}
                >
                  {favorites.title}
                </Label>
                <ScrollView
                  showsHorizontalScrollIndicator={false}
                  contentInsetAdjustmentBehavior="never"
                  layout={{
                    flex: 0,
                    flexDirection: "row",
                    marginHorizontal: -space.screen,
                  }}
                >
                  <ScrollViewContent
                    layout={{
                      width:
                        space.screen * 2 +
                        favorites.items.length * 180 +
                        Math.max(0, favorites.items.length - 1) * 10,
                      flexDirection: "row",
                      flexShrink: 0,
                      paddingHorizontal: space.screen,
                      paddingVertical: spacing.xs,
                      gap: 10,
                    }}
                  >
                    {favorites.items.map((tile) => (
                      <Tap
                        key={tile.key}
                        feedback="tile"
                        stateLayerColor={c.onPrimaryContainer}
                        on={tile.onPress}
                        layout={{
                          width: 180,
                          minHeight: 100,
                          padding: spacing.lg,
                          justifyContent: "space-between",
                          gap: 10,
                        }}
                        style={{
                          cornerRadius: radii.tile,
                          background: c.primaryContainer,
                        }}
                      >
                        <View layout={row}>
                          {tile.avatarText ? (
                            <Label
                              font="labelLargeEmphasized"
                              grow
                              color={c.onPrimaryContainer}
                            >
                              {tile.avatarText}
                            </Label>
                          ) : (
                            <View layout={{ flex: 1 }}>
                              <Glyph
                                name={tile.avatarIcon ?? "Bookmark"}
                                size={18}
                                color={c.onPrimaryContainer}
                              />
                            </View>
                          )}
                          {tile.badge ? (
                            <Label
                              font="labelMedium"
                              color={c.onPrimaryContainer}
                              weight="semibold"
                            >
                              {tile.badge}
                            </Label>
                          ) : (
                            <Glyph
                              name="Star"
                              size={18}
                              color={c.onPrimaryContainer}
                            />
                          )}
                        </View>
                        <Label
                          font="titleMediumEmphasized"
                          lines={2}
                          color={c.onPrimaryContainer}
                        >
                          {tile.title}
                        </Label>
                      </Tap>
                    ))}
                  </ScrollViewContent>
                </ScrollView>
              </View>
            )}
            <View layout={{ ...row, minHeight: 48 }}>
              <Label font="titleMediumEmphasized" grow>
                {list.heading}
              </Label>
              {list.sort && (
                <Tap
                  feedback="pill"
                  on={list.sort.onPress}
                  label={list.sort.label}
                  testID="open-sort"
                  layout={{
                    ...row,
                    minHeight: 48,
                    gap: 6,
                    paddingHorizontal: spacing.sm,
                  }}
                  style={{ cornerRadius: shape.full }}
                >
                  <Glyph
                    name="ArrowDownUp"
                    size={16}
                    color={c.onSurfaceVariant}
                  />
                  <Label font="labelLarge" color={c.onSurfaceVariant}>
                    {list.sort.label}
                  </Label>
                </Tap>
              )}
            </View>
            <ListGroup>
              {list.items.map((item) => (
                <MenuListRow key={item.key} item={item}>
                  <Avatar
                    size={42}
                    radius={21}
                    icon={item.avatarIcon}
                    label={item.avatarText}
                    background={c.primaryContainer}
                    color={c.onPrimaryContainer}
                  />
                  <View layout={{ flex: 1, gap: 2 }}>
                    <Label font="bodyLarge" lines={1}>
                      {item.title}
                    </Label>
                    {item.subtitle ? (
                      <Label muted font="bodySmall" lines={1}>
                        {item.subtitle}
                      </Label>
                    ) : null}
                  </View>
                  <Glyph
                    name={item.trailingAccent ? "Star" : "ChevronRight"}
                    size={19}
                    color={
                      item.trailingAccent ? c.primary : c.onSurfaceVariant
                    }
                  />
                </MenuListRow>
              ))}
            </ListGroup>
          </ScrollViewContent>
        </ScrollView>
      ) : list.loading || emptyState ? (
        <ScrollView contentInsetAdjustmentBehavior="never" layout={{ flex: 1 }}>
          <ScrollViewContent
            layout={{
              flexGrow: 1,
              justifyContent: keyboardInset ? "flex-start" : "center",
              paddingHorizontal: space.screen,
              paddingBottom: keyboardInset || bottomPadding + safe.bottom,
            }}
          >
            {list.loading && (
              <Spinner
                size="large"
                color={c.primary}
                layout={{ padding: spacing.xl }}
              />
            )}
            {emptyState && <EmptyState {...emptyState} />}
          </ScrollViewContent>
        </ScrollView>
      ) : (
        <View layout={{ flex: 1 }} />
      )}
    </View>
  );
}
