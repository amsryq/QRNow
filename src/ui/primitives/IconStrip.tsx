import { FlatList, Image, Pressable, View } from "react-native";
import type { ImageSourcePropType, ListRenderItemInfo } from "react-native";
import { radii } from "../../theme/tokens";
import { Label } from "./kit";

export type IconStripOption = {
  id: string;
  label: string;
  icon: ImageSourcePropType;
  enabled: boolean;
  onPress?: () => void;
};

function StripItem({ option }: { option: IconStripOption }) {
  const content = (
    <View
      style={{
        alignItems: "center",
        gap: 8,
        paddingVertical: 14,
        opacity: option.enabled ? 1 : 0.45,
      }}
    >
      <Image
        source={option.icon}
        resizeMode="cover"
        style={{ width: 46, height: 46, borderRadius: radii.icon }}
      />
      <Label font="meta">{option.label}</Label>
    </View>
  );
  if (!option.enabled || !option.onPress) {
    return <View style={{ width: 88 }}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={option.onPress}
      style={{ width: 88 }}
    >
      {content}
    </Pressable>
  );
}

function renderStripItem({ item }: ListRenderItemInfo<IconStripOption>) {
  return (
    <View style={{ width: 98 }}>
      <StripItem option={item} />
    </View>
  );
}

export function IconStrip({
  title,
  options,
}: {
  title: string;
  options: ReadonlyArray<IconStripOption>;
}) {
  return (
    <>
      <Label font="name">{title}</Label>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ height: 105 }}
        data={options}
        keyExtractor={(option) => option.id}
        renderItem={renderStripItem}
      />
    </>
  );
}
