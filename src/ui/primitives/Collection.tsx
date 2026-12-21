import type { IconName } from "./kit";

export type EntityRowData = {
  key: string;
  testID?: string;
  actions?: Array<{ label: string; onPress: () => void }>;
  title: string;
  subtitle?: string;
  distance?: string;
  avatarIcon?: IconName;
  avatarText?: string;
  trailingIcon?: IconName;
  trailingAccent?: boolean;
  onPress: () => void;
};

export type TileItemData = {
  key: string;
  title: string;
  badge?: string;
  avatarIcon?: IconName;
  avatarText?: string;
  trailingIcon?: IconName;
  onPress: () => void;
};
