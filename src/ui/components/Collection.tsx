import type { IconName } from "./Glyph";
import type { ListRowVariant } from "./ListRow";

export type EntityRowData = {
  key: string;
  testID?: string;
  actions?: Array<{
    label: string;
    icon?: IconName;
    variant?: ListRowVariant;
    onPress: () => void;
  }>;
  title: string;
  subtitle?: string;
  distance?: string;
  avatarIcon?: IconName;
  trailingIcon?: IconName;
  trailingAccent?: boolean;
  onPress: () => void;
};

export type TileItemData = {
  key: string;
  title: string;
  badge?: string;
  avatarIcon?: IconName;
  trailingIcon?: IconName;
  onPress: () => void;
};
