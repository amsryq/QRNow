import { FlatList, Image, Pressable, StyleSheet, View } from "react-native";
import type { ImageSourcePropType, ListRenderItemInfo } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { radii } from "../../theme/tokens";
import { Label, useTheme } from "./kit";

export type IconStripOption = {
  id: string;
  label: string;
  icon: ImageSourcePropType;
  enabled: boolean;
  onPress?: () => void;
};

function StripItem({ option }: { option: IconStripOption }) {
  const { dark, colors: c } = useTheme();
  const disabled = !option.enabled || !option.onPress;
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityState={{ disabled }}
      onPress={disabled ? undefined : option.onPress}
      style={{ width: 66 }}
    >
      <View
        style={{
          alignItems: "center",
          gap: 6,
          paddingVertical: 2,
          opacity: option.enabled ? 1 : 0.55,
        }}
      >
        <Image
          source={option.icon}
          resizeMode="cover"
          style={{
            width: 44,
            height: 44,
            borderRadius: radii.icon,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.06)",
          }}
        />
        <Label
          font="meta"
          lines={1}
          color={option.enabled ? c.ink : c.secondary}
          style={{ fontSize: 11, lineHeight: 14, textAlign: "center" }}
        >
          {option.label}
        </Label>
      </View>
    </Pressable>
  );
}

function renderStripItem({ item }: ListRenderItemInfo<IconStripOption>) {
  return <StripItem option={item} />;
}

export function IconStrip({
  title,
  options,
}: {
  title: string;
  options: ReadonlyArray<IconStripOption>;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={{ paddingTop: 10, paddingBottom: 10, gap: 8 }}>
      <Label
        font="meta"
        color={c.secondary}
        style={{ fontWeight: "700", paddingHorizontal: 12 }}
      >
        {title}
      </Label>
      <View style={{ position: "relative" }}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingLeft: 12, paddingRight: 28, gap: 4 }}
          data={options}
          keyExtractor={(option) => option.id}
          renderItem={renderStripItem}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: 28,
          }}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="stripEdgeFade" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={c.surface} stopOpacity="0" />
                <Stop offset="1" stopColor={c.surface} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="url(#stripEdgeFade)"
            />
          </Svg>
        </View>
      </View>
    </View>
  );
}
