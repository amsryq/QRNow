import { useContext, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { processColor, View } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { spring, springs } from "../theme/motion";
import { useColors } from "../theme/ThemeProvider";
import { space, spacing } from "../theme/tokens";
import type { PaletteColors } from "../theme/tokens";
import { row } from "../theme/layout";
import { Glyph } from "./Glyph";
import type { IconName } from "./Glyph";
import { Label } from "./Label";
import { Tap } from "./Tap";
import type { PressAnchor } from "./Tap";
import { ReducedMotion } from "./MotionPreference";
import { Grouped } from "./ListGroup";
import { haptic } from "../../native/store";

export type ListRowVariant = "row" | "destructive" | "accent";

function ToggleSwitch({ value }: { value: boolean }) {
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const trackRef = useRef<ViewRef>(null);
  const thumbRef = useRef<ViewRef>(null);
  const mountedRef = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    const previous = mountedRef.current;
    mountedRef.current = value;
    const immediate = previous === null || previous === value || reduced;
    const targetX = value ? 20 : 0;
    const targetScale = value ? 1 : 0.72;
    const trackBg = processColor(value ? c.primary : c.surfaceContainerHighest);
    const borderCol = processColor(value ? c.primary : c.outline);
    const thumbBg = processColor(value ? c.onPrimary : c.outline);

    const setBorder = (target: ViewRef) => {
      if (typeof target.setBorderColor === "function") {
        target.setBorderColor(borderCol);
      }
    };

    if (track) {
      if (immediate) {
        track.setBackgroundColor(trackBg);
        setBorder(track);
      } else {
        spring(track, springs.fastEffects, false, () => {
          track.setBackgroundColor(trackBg);
          setBorder(track);
        });
      }
    }
    if (thumb) {
      if (immediate) {
        thumb.setTranslation(targetX, 0, 0);
        thumb.setScale(targetScale, targetScale, 1);
        thumb.setBackgroundColor(thumbBg);
      } else {
        spring(thumb, springs.fastSpatial, false, () => {
          thumb.setTranslation(targetX, 0, 0);
          thumb.setScale(targetScale, targetScale, 1);
          thumb.setBackgroundColor(thumbBg);
        });
      }
    }
  }, [
    value,
    reduced,
    c.primary,
    c.surfaceContainerHighest,
    c.outline,
    c.onPrimary,
  ]);

  return (
    <View
      ref={trackRef}
      isUserInteractionEnabled={false}
      layout={{
        width: 52,
        height: 32,
        padding: 4,
        justifyContent: "center",
        alignItems: "flex-start",
        borderWidth: 2,
      }}
      style={{
        cornerRadius: 16,
        background: value ? c.primary : c.surfaceContainerHighest,
        borderColor: value ? c.primary : c.outline,
      }}
    >
      <View
        ref={thumbRef}
        layout={{
          width: 24,
          height: 24,
        }}
        style={{
          cornerRadius: 12,
          background: value ? c.onPrimary : c.outline,
        }}
      />
    </View>
  );
}

function resolveRowAppearance(
  variant: ListRowVariant,
  selected: boolean,
  grouped: boolean,
  single: boolean,
  c: PaletteColors,
) {
  return {
    minHeight: 52,
    justifyContent: "flex-start" as const,
    background: selected ? c.primaryContainer : c.card,
    cornerRadius: grouped && !single ? space.inner : space.corner,
    font: "bodyLarge" as const,
    grow: true,
    labelColor:
      variant === "destructive"
        ? c.error
        : selected
          ? c.onPrimaryContainer
          : variant === "accent"
            ? c.primary
            : c.onSurface,
  };
}

export function ListRow({
  children,
  icon,
  label,
  testID,
  on,
  onLongPress,
  active = false,
  variant = "row",
  selected,
  chevron = false,
  checked,
}: {
  children?: ReactNode;
  icon?: IconName;
  label: string;
  testID?: string;
  on: () => void;
  onLongPress?: (anchor: PressAnchor) => void;
  active?: boolean;
  variant?: ListRowVariant;
  selected?: boolean;
  chevron?: boolean;
  checked?: boolean;
}) {
  const c = useColors();
  const { grouped, single } = useContext(Grouped);
  const reduced = useContext(ReducedMotion);
  const checkRef = useRef<ViewRef>(null);
  const wasSelectedRef = useRef(selected);
  const appearance = resolveRowAppearance(
    variant,
    selected ?? false,
    grouped,
    single,
    c,
  );
  const isSwitch = checked !== undefined;

  useLayoutEffect(() => {
    const wasSelected = wasSelectedRef.current;
    wasSelectedRef.current = selected;
    const node = checkRef.current;
    if (!node || !selected || wasSelected || reduced) {
      return;
    }
    node.opacity = 0;
    node.setScale(0.5, 0.5, 1);
    spring(node, springs.fastSpatial, false, () => {
      node.opacity = 1;
      node.setScale(1, 1, 1);
    });
  }, [selected, reduced]);

  return (
    <Tap
      on={() => {
        if (selected === false) {
          haptic("selection");
        }
        on();
      }}
      onLongPress={onLongPress}
      active={active}
      feedback="row"
      stateLayerColor={appearance.labelColor}
      label={label}
      testID={testID}
      layout={{
        ...row,
        minHeight: children ? 68 : appearance.minHeight,
        gap: children ? spacing.md : row.gap,
        justifyContent: appearance.justifyContent,
        paddingHorizontal: spacing.lg,
        paddingVertical: children ? 14 : 10,
        marginVertical: grouped ? 0 : 6,
      }}
      style={{
        background: appearance.background,
        cornerRadius: appearance.cornerRadius,
      }}
    >
      {children ?? (
        <>
          {icon && <Glyph name={icon} color={appearance.labelColor} />}
          <Label
            font={appearance.font}
            grow={appearance.grow}
            color={appearance.labelColor}
            weight={variant === "accent" || selected ? "semibold" : undefined}
          >
            {label}
          </Label>
          {isSwitch ? (
            <ToggleSwitch value={checked} />
          ) : selected ? (
            <View ref={checkRef}>
              <Glyph name="Check" color={c.onPrimaryContainer} />
            </View>
          ) : chevron ? (
            <Glyph name="ChevronRight" size={18} color={c.onSurfaceVariant} />
          ) : null}
        </>
      )}
    </Tap>
  );
}
