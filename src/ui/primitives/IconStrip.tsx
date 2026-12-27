import { useState } from "react";
import { Image, ScrollView, ScrollViewContent, View } from "nitro-ui-renderer";
import type { Asset } from "../../host/assets";
import { radii } from "../../theme/tokens";
import { HAIRLINE, Label, Tap, useTheme } from "./kit";

export type IconStripOption = {
  id: string;
  label: string;
  icon: Asset;
  enabled: boolean;
  onPress?: () => void;
};

function StripItem({ option }: { option: IconStripOption }) {
  const { dark, colors: c } = useTheme();
  const [bitmap] = useState(() => option.icon.load());
  const disabled = !option.enabled || !option.onPress;
  return (
    <Tap
      feedback="pill"
      label={option.label}
      disabled={disabled}
      on={option.onPress}
      layout={{ width: 66 }}
      style={{ cornerRadius: radii.icon }}
    >
      <View
        layout={{
          alignItems: "center",
          gap: 6,
          paddingVertical: 2,
        }}
        style={{ opacity: option.enabled ? 1 : 0.55 }}
      >
        <Image
          image={bitmap}
          resizeMode="cover"
          layout={{
            width: 44,
            height: 44,
            borderWidth: HAIRLINE,
            overflow: "hidden",
          }}
          style={{
            cornerRadius: radii.icon,
            borderColor: dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.06)",
          }}
        />
        <Label
          font="meta"
          lines={1}
          size={11}
          lineHeight={14}
          align="center"
          color={option.enabled ? c.onSurface : c.onSurfaceVariant}
        >
          {option.label}
        </Label>
      </View>
    </Tap>
  );
}

const ITEM_WIDTH = 66;
const ITEM_GAP = 4;
const PADDING_LEFT = 12;
const PADDING_RIGHT = 28;

export function IconStrip({
  title,
  options,
}: {
  title: string;
  options: ReadonlyArray<IconStripOption>;
}) {
  const { colors: c } = useTheme();
  const contentWidth =
    PADDING_LEFT +
    PADDING_RIGHT +
    options.length * ITEM_WIDTH +
    Math.max(0, options.length - 1) * ITEM_GAP;

  return (
    <View layout={{ paddingTop: 10, paddingBottom: 10, gap: 8 }}>
      <Label
        font="labelMedium"
        weight="bold"
        color={c.onSurfaceVariant}
        layout={{ paddingHorizontal: 12 }}
      >
        {title}
      </Label>
      <View layout={{ position: "relative" }}>
        <ScrollView
          showsHorizontalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          layout={{ flex: 0, flexDirection: "row" }}
        >
          <ScrollViewContent
            layout={{
              width: contentWidth,
              flexDirection: "row",
              flexShrink: 0,
              paddingLeft: PADDING_LEFT,
              paddingRight: PADDING_RIGHT,
              gap: ITEM_GAP,
            }}
          >
            {options.map((option) => (
              <StripItem key={option.id} option={option} />
            ))}
          </ScrollViewContent>
        </ScrollView>
        <View
          isUserInteractionEnabled={false}
          layout={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: 28,
          }}
          style={{
            background: {
              type: "linear-gradient",
              colors: [c.card + "00", c.card],
              start: { x: 0, y: 0 },
              end: { x: 1, y: 0 },
            },
          }}
        />
      </View>
    </View>
  );
}
