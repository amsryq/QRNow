import { useContext, useLayoutEffect, useRef, useState } from "react";
import { View } from "nitro-ui-renderer";
import type { Animator, ViewRef } from "nitro-ui-renderer";
import { spring, springs } from "../theme/motion";
import { shape, spacing } from "../theme/tokens";
import { AnchoredMenu } from "./AnchoredMenu";
import type { AnchoredMenuItem, MenuAnchor } from "./AnchoredMenu";
import { Button } from "./Button";
import { Glyph } from "./Glyph";
import { Tap } from "./Tap";
import { useColors } from "../theme/ThemeProvider";
import type { IconName } from "./Glyph";
import { ReducedMotion } from "./MotionPreference";
import { haptic } from "../../native/store";

type PrimaryAction = {
  readonly label: string;
  readonly eyebrow?: string;
  readonly accessibilityLabel?: string;
  readonly icon?: IconName;
  readonly lines?: number;
  readonly testID?: string;
  readonly on: () => void;
};

type Props = {
  readonly primary?: PrimaryAction;
  readonly menuLabel: string;
  readonly menuTitle?: string;
  readonly menuSubtitle?: string;
  readonly menuTestID?: string;
  readonly fill?: boolean;
  readonly minHeight?: number;
  readonly items: ReadonlyArray<AnchoredMenuItem>;
};

export function SplitButton({
  primary,
  menuLabel,
  menuTitle,
  menuSubtitle,
  menuTestID,
  fill = false,
  minHeight = 48,
  items,
}: Props) {
  const colors = useColors();
  const reduced = useContext(ReducedMotion);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const [expanded, setExpanded] = useState(false);
  const triggerRef = useRef<ViewRef>(null);
  const chevronRef = useRef<ViewRef>(null);
  const mountedRef = useRef(false);
  const segmented = Boolean(primary);
  const pillRadius = Math.round(minHeight / 2);

  useLayoutEffect(() => {
    const view = triggerRef.current;
    const chevron = chevronRef.current;
    const isInitial = !mountedRef.current;
    mountedRef.current = true;
    const animators: Array<Animator> = [];

    if (view && segmented) {
      const radius = expanded ? pillRadius : shape.extraSmall;
      if (isInitial || reduced || view.cornerRadius === radius) {
        view.cornerRadius = radius;
      } else {
        const morph = spring(view, springs.fastSpatial, false, () => {
          view.cornerRadius = radius;
        });
        if (morph) {
          animators.push(morph);
        }
      }
    }

    if (chevron && segmented) {
      const targetRotation = expanded ? 180 : 0;
      const targetOffsetX = expanded ? 0 : -1;
      if (isInitial || reduced) {
        chevron.setRotation(targetRotation);
        chevron.setTranslation(targetOffsetX, 0, 0);
      } else {
        const spin = spring(chevron, springs.fastSpatial, false, () => {
          chevron.setRotation(targetRotation);
          chevron.setTranslation(targetOffsetX, 0, 0);
        });
        if (spin) {
          animators.push(spin);
        }
      }
    }

    return () => {
      for (const animator of animators) {
        animator.stopAnimation(true);
      }
    };
  }, [expanded, segmented, reduced, pillRadius]);

  function openMenu() {
    if (anchor) {
      return;
    }
    const frame = triggerRef.current?.getFrameInWindow();
    if (!frame) {
      return;
    }
    haptic("tap");
    setAnchor(frame);
    setExpanded(true);
  }

  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: segmented ? "stretch" : "center",
        gap: spacing.xxs,
        ...(fill ? { flex: 1, minWidth: 0 } : undefined),
      }}
    >
      {primary && (
        <Button
          {...primary}
          variant="primary"
          segment="start"
          grow={fill}
          minHeight={minHeight}
        />
      )}
      <View
        ref={triggerRef}
        layout={{
          width: 48,
          ...(segmented ? { minHeight } : { height: minHeight }),
          overflow: "hidden",
        }}
        style={{ cornerRadius: segmented ? shape.extraSmall : pillRadius }}
      >
        <Tap
          label={menuLabel}
          testID={menuTestID}
          feedback="pill"
          stateLayerColor={
            segmented
              ? colors.onPrimary
              : expanded
                ? colors.onPrimaryContainer
                : colors.onSurface
          }
          on={openMenu}
          layout={{ flex: 1, justifyContent: "center", alignItems: "center" }}
          style={{
            background: segmented
              ? colors.primary
              : expanded
                ? colors.primaryContainer
                : colors.surfaceContainerHigh,
            cornerRadius: pillRadius,
            maskedCorners: segmented ? ["topRight", "bottomRight"] : undefined,
          }}
        >
          {segmented ? (
            <View ref={chevronRef}>
              <Glyph name="ChevronDown" size={20} color={colors.onPrimary} />
            </View>
          ) : (
            <Glyph
              name="EllipsisVertical"
              size={20}
              color={
                expanded ? colors.onPrimaryContainer : colors.onSurfaceVariant
              }
            />
          )}
        </Tap>
      </View>
      {anchor && (
        <AnchoredMenu
          anchor={anchor}
          title={menuTitle}
          subtitle={menuSubtitle}
          items={items}
          align="end"
          onClosing={() => setExpanded(false)}
          onClose={() => {
            setExpanded(false);
            setAnchor(undefined);
          }}
        />
      )}
    </View>
  );
}
