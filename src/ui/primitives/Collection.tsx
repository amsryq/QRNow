import { FlatList, View } from "react-native";
import type { ListRenderItemInfo } from "react-native";
import { useCallback } from "react";
import { space, radii, favoriteTones } from "../../theme/tokens";
import { Avatar, Glyph, Label, ListGroup, Tap, useTheme } from "./kit";
import { row } from "./kitSupport";
import type { IconName } from "./kit";

export type EntityRowData = {
  key: string;
  testID?: string;
  title: string;
  subtitle?: string;
  avatarIcon?: IconName;
  avatarText?: string;
  trailingIcon?: IconName;
  trailingAccent?: boolean;
  onPress: () => void;
};

export function EntityRow({ item }: { item: EntityRowData }) {
  const { colors: c } = useTheme();
  return (
    <Tap
      testID={item.testID}
      on={item.onPress}
      style={{
        ...row,
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: c.surface,
        borderRadius: space.inner,
      }}
    >
      <Avatar icon={item.avatarIcon} label={item.avatarText} />
      <View style={{ flex: 1 }}>
        <Label font="item">{item.title}</Label>
        {item.subtitle ? (
          <Label font="meta" muted>
            {item.subtitle}
          </Label>
        ) : null}
      </View>
      {item.trailingIcon ? (
        <Glyph
          name={item.trailingIcon}
          size={item.trailingAccent ? 19 : 18}
          color={item.trailingAccent ? c.blue : undefined}
        />
      ) : null}
    </Tap>
  );
}

export function EntityList({ items }: { items: Array<EntityRowData> }) {
  if (!items.length) {
    return null;
  }
  return (
    <ListGroup>
      {items.map((item) => (
        <EntityRow key={item.key} item={item} />
      ))}
    </ListGroup>
  );
}

export type TileItemData = {
  key: string;
  title: string;
  badge?: string;
  avatarIcon?: IconName;
  avatarText?: string;
  trailingIcon?: IconName;
  onPress: () => void;
};

const TILE_WIDTH = 202;
const TILE_HEIGHT = 114;

function TileCard({ item, index }: { item: TileItemData; index: number }) {
  const { colors: c, dark } = useTheme();
  const [background, accent] =
    favoriteTones[index % favoriteTones.length][dark ? "dark" : "light"];
  return (
    <Tap
      on={item.onPress}
      style={{
        width: TILE_WIDTH,
        height: TILE_HEIGHT,
        padding: 12,
        backgroundColor: background,
        borderRadius: radii.tile,
      }}
    >
      <View
        style={{
          ...row,
          justifyContent: "space-between",
          gap: 4,
          marginBottom: 8,
        }}
      >
        <Avatar
          size={36}
          radius={15}
          iconSize={19}
          icon={item.avatarIcon}
          label={item.avatarText}
          background={c.tileBadge}
          color={accent}
        />
        {item.badge ? (
          <Label font="copy">{item.badge}</Label>
        ) : item.trailingIcon ? (
          <Glyph name={item.trailingIcon} size={17} color={accent} />
        ) : null}
      </View>
      <Label font="name" lines={2}>
        {item.title}
      </Label>
    </Tap>
  );
}

function TileShelfItem({
  item,
  index,
  last,
}: {
  item: TileItemData;
  index: number;
  last: boolean;
}) {
  return (
    <View style={{ marginRight: last ? 0 : 10 }}>
      <TileCard item={item} index={index} />
    </View>
  );
}

export function TileShelf({
  title,
  items,
}: {
  title: string;
  items: Array<TileItemData>;
}) {
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<TileItemData>) => (
      <TileShelfItem item={item} index={index} last={index === items.length - 1} />
    ),
    [items.length],
  );

  if (!items.length) {
    return null;
  }
  return (
    <View style={{ gap: 10, marginBottom: 18 }}>
      <Label font="heading">{title}</Label>
      {items.length === 1 ? (
        <TileCard item={items[0]} index={0} />
      ) : (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
        />
      )}
    </View>
  );
}
