import { useContext, useLayoutEffect, useRef } from "react";
import {
  ScrollView,
  ScrollViewContent,
  View,
  useKeyboardInset,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import SedekahMasjid from "../../assets/ui/SedekahMasjid.svg.qrnow";
import SedekahLight from "../../assets/ui/SedekahWordmark.svg.qrnow";
import SedekahDark from "../../assets/ui/SedekahWordmarkDark.svg.qrnow";
import WordmarkLight from "../../assets/ui/Wordmark.svg.qrnow";
import WordmarkDark from "../../assets/ui/WordmarkDark.svg.qrnow";
import { spring, springs } from "../../theme/motion";
import { useTheme } from "../../theme/ThemeProvider";
import { radii, shape, space, spacing } from "../../theme/tokens";
import { ConnectedTabs } from "../primitives/ConnectedTabs";
import { InfoDialog } from "../primitives/InfoDialog";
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
  readonly headerActions: {
    readonly recentLabel: string;
    readonly settingsLabel: string;
    readonly onOpenRecent: () => void;
    readonly onOpenSettings: () => void;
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
    readonly source?: {
      readonly credit: string;
      readonly title: string;
      readonly notice: string;
      readonly privacy: string;
    };
    readonly nearby?: {
      label: string;
      active: boolean;
      onPress: () => void;
    };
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
    readonly loading?: string;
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
  busy,
  search,
}: {
  readonly busy: boolean;
  readonly search: LibraryScreenProps["search"];
}) {
  const c = useColors();
  const SedekahWordmark = useTheme().dark ? SedekahDark : SedekahLight;
  return (
    <>
      <TextField
        value={search.query}
        accessibilityLabel={search.placeholder}
        placeholder={search.placeholder}
        onSubmit={search.onSubmit}
        onChangeText={search.onQueryChange}
        marginBottom={search.source ? 0 : spacing.md}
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
      {search.source && (
        <View layout={{ ...row, justifyContent: "flex-end" }}>
          <InfoDialog
            title={search.source.title}
            details={[search.source.notice]}
            advice={search.source.privacy}
          >
            <View
              layout={{
                ...row,
                gap: spacing.xs,
                paddingHorizontal: spacing.sm,
              }}
            >
              <Label font="meta" muted>
                {search.source.credit}
              </Label>
              <SedekahMasjid width={22} height={22} />
              <SedekahWordmark width={72} height={16} />
              <Glyph name="Info" size={16} color={c.onSurfaceVariant} />
            </View>
          </InfoDialog>
        </View>
      )}
      {search.submitLabel && search.onSubmit && (
        <View layout={{ marginBottom: spacing.sm }}>
          <ConnectedTabs
            disabled={busy}
            first={{
              testID: "directory-search",
              label: search.submitLabel,
              onSelect: search.onSubmit,
            }}
            second={
              search.nearby && {
                testID: "directory-nearby",
                label: search.nearby.label,
                onSelect: search.nearby.onPress,
              }
            }
            secondSelected={!!search.nearby?.active}
          />
        </View>
      )}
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
    </>
  );
}

export function LibraryScreen({
  scrollKey,
  headerActions,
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
      <View
        layout={{ paddingHorizontal: space.screen, paddingTop: spacing.md }}
      >
        <Header {...headerActions} />
        <SearchSection
          key={list.directory ? undefined : scrollKey}
          search={search}
          busy={!!list.loading}
        />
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
      {list.items.length ? (
        <ScrollView
          key={scrollKey}
          contentInsetAdjustmentBehavior="never"
          layout={{ flex: 1 }}
        >
          <ScrollViewContent
            ref={listAnimRef}
            layout={{
              paddingHorizontal: space.screen,
              paddingBottom: space.dockClearance + safe.bottom,
            }}
          >
            {!list.directory && favorites && favorites.items.length > 0 && (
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
                          <View layout={{ flex: 1 }}>
                            {tile.avatarIcon ? (
                              <Glyph
                                name={tile.avatarIcon}
                                size={18}
                                color={c.onPrimaryContainer}
                              />
                            ) : (
                              <Avatar name={tile.title} size={32} />
                            )}
                          </View>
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
              {!list.directory && list.sort ? (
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
              ) : null}
            </View>
            <ListGroup>
              {list.items.map((item) => (
                <MenuListRow
                  key={item.key}
                  item={item}
                  accessibilityLabel={
                    list.directory
                      ? [item.title, item.distance, item.subtitle]
                          .filter(Boolean)
                          .join(", ")
                      : undefined
                  }
                >
                  <Avatar
                    size={42}
                    radius={21}
                    icon={list.directory ? undefined : item.avatarIcon}
                    name={item.title}
                    background={c.primaryContainer}
                    color={c.onPrimaryContainer}
                  />
                  <View layout={{ flex: 1, gap: 2 }}>
                    <Label font="bodyLarge" lines={list.directory ? 2 : 1}>
                      {item.title}
                    </Label>
                    {(item.distance || item.subtitle) && (
                      <View
                        layout={{
                          ...row,
                          alignItems: "flex-start",
                          gap: spacing.sm,
                        }}
                      >
                        {item.distance ? (
                          <Label
                            font="labelMedium"
                            color={c.primary}
                            layout={{ flexShrink: 0 }}
                          >
                            {item.distance}
                          </Label>
                        ) : null}
                        {item.subtitle ? (
                          <Label
                            muted
                            font="bodySmall"
                            lines={list.directory ? undefined : 1}
                          >
                            {item.subtitle}
                          </Label>
                        ) : null}
                      </View>
                    )}
                  </View>
                  <Glyph
                    name={
                      item.trailingAccent
                        ? "Star"
                        : (item.trailingIcon ?? "ChevronRight")
                    }
                    size={19}
                    color={item.trailingAccent ? c.primary : c.onSurfaceVariant}
                  />
                </MenuListRow>
              ))}
            </ListGroup>
            {list.loading ? (
              <View
                layout={{
                  alignItems: "center",
                  gap: spacing.sm,
                  padding: spacing.xl,
                }}
              >
                <Spinner color={c.primary} />
                <Label muted align="center">
                  {list.loading}
                </Label>
              </View>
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
      ) : list.loading || emptyState ? (
        <ScrollView contentInsetAdjustmentBehavior="never" layout={{ flex: 1 }}>
          <ScrollViewContent
            layout={{
              flexGrow: 1,
              justifyContent: keyboardInset ? "flex-start" : "center",
              paddingHorizontal: space.screen,
              paddingBottom: keyboardInset || space.dockClearance + safe.bottom,
            }}
          >
            {list.loading && (
              <View
                layout={{
                  alignItems: "center",
                  gap: spacing.sm,
                  paddingVertical: spacing.xl,
                }}
              >
                <Spinner size="large" color={c.primary} />
                <Label muted align="center">
                  {list.loading}
                </Label>
              </View>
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
