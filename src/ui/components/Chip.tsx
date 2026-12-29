import { useContext, useLayoutEffect, useRef } from "react";
import { View, processColor } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { spring, springs } from "../theme/motion";
import { shape, spacing } from "../theme/tokens";
import { Glyph } from "./Glyph";
import { Label } from "./Label";
import { Tap } from "./Tap";
import { row } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import type { IconName } from "./Glyph";
import { ReducedMotion } from "./MotionPreference";

export type ChipProps = {
  readonly label: string;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly selected?: boolean;
  readonly leadingIcon?: IconName;
  readonly expanded?: boolean;
  readonly onPress: () => void;
};

export function Chip({
  label,
  accessibilityLabel,
  testID,
  selected = false,
  leadingIcon,
  expanded,
  onPress,
}: ChipProps) {
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const surface = useRef<ViewRef>(null);
  const leading = useRef<ViewRef>(null);
  const arrow = useRef<ViewRef>(null);
  const mounted = useRef(false);
  const color = selected ? c.onSecondaryContainer : c.onSurfaceVariant;

  useLayoutEffect(() => {
    const node = surface.current;
    if (!node) {
      return;
    }
    const animation = spring(node, springs.fastEffects, reduced || !mounted.current, () => {
      node.setBackgroundColor(processColor(selected ? c.secondaryContainer : "#00000000"));
      node.setBorderColor?.(processColor(selected ? c.secondaryContainer : c.outlineVariant));
    });
    return () => animation?.stopAnimation(true);
  }, [selected, reduced, c.secondaryContainer, c.outlineVariant]);

  useLayoutEffect(() => {
    const node = leading.current;
    if (!node) {
      return;
    }
    if (mounted.current && !reduced) {
      node.setScale(0.5, 0.5, 1);
    }
    const animation = spring(node, springs.fastSpatial, reduced || !mounted.current, () => {
      node.setScale(1, 1, 1);
    });
    return () => animation?.stopAnimation(true);
  }, [leadingIcon, reduced]);

  useLayoutEffect(() => {
    const node = arrow.current;
    if (!node) {
      return;
    }
    const animation = spring(node, springs.fastSpatial, reduced || !mounted.current, () => {
      node.setRotation(expanded ? 180 : 0);
    });
    return () => animation?.stopAnimation(true);
  }, [expanded, reduced]);

  useLayoutEffect(() => {
    mounted.current = true;
  }, []);

  return (
    <Tap
      testID={testID}
      label={accessibilityLabel ?? label}
      feedback="pill"
      stateLayerColor={color}
      on={onPress}
      layout={{ minHeight: 48, justifyContent: "center" }}
      style={{ cornerRadius: shape.small }}
    >
      <View
        ref={surface}
        layout={{
          ...row,
          gap: spacing.xs,
          minHeight: 32,
          paddingHorizontal: spacing.md,
          borderWidth: 1,
        }}
        style={{ cornerRadius: shape.small }}
      >
        {leadingIcon && (
          <View ref={leading}>
            <Glyph name={leadingIcon} size={18} color={color} />
          </View>
        )}
        <Label font="labelLarge" color={color}>{label}</Label>
        {expanded !== undefined && (
          <View ref={arrow}>
            <Glyph name="ChevronDown" size={18} color={color} />
          </View>
        )}
      </View>
    </Tap>
  );
}
