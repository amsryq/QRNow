import { useMemo } from "react";
import { View, List, createListDataSource } from "nitro-ui-renderer";
import { space, radii, favoriteTones } from "../../theme/tokens";
import { Avatar, Glyph, Label, ListGroup, Tap, row, useTheme } from "./kit";
import type { IconName } from "./kit";

export type EntityRowData = {
  key: string;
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
      on={item.onPress}
      layout={{ ...row, gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}
      style={{ background: c.surface, cornerRadius: space.inner }}
    >
      <Avatar icon={item.avatarIcon} label={item.avatarText} />
      <View layout={{ flex: 1 }}>
        <Label font="item">{item.title}</Label>
        {item.subtitle && (
          <Label font="meta" muted>
            {item.subtitle}
          </Label>
        )}
      </View>
      {item.trailingIcon && (
        <Glyph
          name={item.trailingIcon}
          size={item.trailingAccent ? 19 : 18}
          color={item.trailingAccent ? c.blue : undefined}
        />
      )}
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
      layout={{ width: TILE_WIDTH, height: TILE_HEIGHT, padding: 12 }}
      style={{ background, cornerRadius: radii.tile }}
    >
      <View
        layout={{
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
        ) : (
          item.trailingIcon && (
            <Glyph name={item.trailingIcon} size={17} color={accent} />
          )
        )}
      </View>
      <Label font="name" lines={2}>
        {item.title}
      </Label>
    </Tap>
  );
}

export function TileShelf({
  title,
  items,
}: {
  title: string;
  items: Array<TileItemData>;
}) {
  const source = useMemo(() => {
    const list = createListDataSource<{ tile: TileItemData }>();
    list.replaceData(
      items.map((item, index) => ({
        key: item.key,
        type: "tile",
        data: item,
        width: TILE_WIDTH + (index === items.length - 1 ? 0 : 10),
      })),
    );
    return list;
  }, [items]);

  const renderers = useMemo(
    () => ({
      tile: ({
        item: cell,
        index,
      }: {
        item: { data: TileItemData };
        index: number;
      }) => <TileCard item={cell.data} index={index} />,
    }),
    [],
  );

  if (!items.length) {
    return null;
  }

  return (
    <View layout={{ gap: 10, marginBottom: 18 }}>
      <Label font="heading">{title}</Label>
      {items.length === 1 ? (
        <TileCard item={items[0]} index={0} />
      ) : (
        <List
          horizontal
          layout={{ flex: 0, height: TILE_HEIGHT, minHeight: TILE_HEIGHT }}
          dataSource={source}
          renderers={renderers}
        />
      )}
    </View>
  );
}
