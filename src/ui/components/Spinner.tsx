import { useContext } from "react";
import { View } from "nitro-ui-renderer";
import { useColors } from "../theme/ThemeProvider";
import { ProgressRing } from "./ProgressRing";
import { ReducedMotion } from "./MotionPreference";
import type { LayoutProps } from "../theme/layout";

export function Spinner({
  color,
  size = "small",
  layout,
}: {
  color?: string;
  size?: "small" | "large";
  layout?: LayoutProps;
}) {
  const c = useColors();
  const dimension = size === "large" ? 36 : 20;
  const reduced = useContext(ReducedMotion);
  return (
    <View
      layout={{ alignItems: "center", justifyContent: "center", ...layout }}
    >
      <ProgressRing
        layout={{ width: dimension, height: dimension }}
        diameter={dimension}
        tint={color ?? c.primary}
        reduced={reduced}
      />
    </View>
  );
}
