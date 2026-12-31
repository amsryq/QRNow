import { View } from "nitro-ui-renderer";
import { haptic } from "../../native/store";
import { shape, spacing } from "../theme/tokens";
import { Button } from "./Button";
import type { ButtonProps } from "./Button";
import type { IconName } from "./Glyph";

export function IconButton(
  props: Omit<ButtonProps, "iconOnly"> & { icon: IconName },
) {
  return <Button variant="ghost" {...props} iconOnly />;
}

export type ConnectedIconAction = {
  readonly icon: IconName;
  readonly label: string;
  readonly testID?: string;
  readonly on: () => void;
};

/** M3 Expressive connected icon button group (pill outer corners, 8dp inner corners, 2dp seam). */
export function IconButtonGroup({
  items,
  variant = "tonal",
}: {
  readonly items: ReadonlyArray<ConnectedIconAction>;
  readonly variant?: "tonal" | "secondary" | "primary";
}) {
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xxs,
      }}
    >
      {items.map((item, index) => {
        const segment =
          items.length <= 1
            ? undefined
            : index === 0
              ? "start"
              : index === items.length - 1
                ? "end"
                : "middle";
        return (
          <IconButton
            key={item.testID ?? item.label}
            variant={variant}
            segment={segment}
            innerRadius={shape.small}
            icon={item.icon}
            label={item.label}
            testID={item.testID}
            on={() => {
              haptic("tap");
              item.on();
            }}
          />
        );
      })}
    </View>
  );
}
