import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Application, ScrollView, ScrollViewContent, View, useSafeAreaInsets } from "nitro-ui-renderer";
import type { Animator, ViewRef } from "nitro-ui-renderer";
import { useBackPress, useWindowSize } from "../../native/bindings";
import { libraryStore } from "../../native/store";
import {
  exitMs,
  spring,
  springs,
  stagger,
  timed,
  tween,
} from "../theme/motion";
import { shape, space, spacing } from "../theme/tokens";
import { HAIRLINE, fillLayout } from "../theme/layout";
import { Label } from "./Label";
import { ListGroup } from "./ListGroup";
import { ListRow } from "./ListRow";
import { Tap } from "./Tap";
import { useColors } from "../theme/ThemeProvider";
import type { IconName } from "./Glyph";
import type { ListRowVariant } from "./ListRow";
import { ReducedMotion } from "./MotionPreference";
import { Overlay } from "./Overlay";

export type MenuAnchor = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Optional finger X coordinate in window space for horizontal anchoring. */
  readonly touchX?: number;
};

export type AnchoredMenuItem = {
  readonly key?: string;
  readonly label: string;
  readonly icon?: IconName;
  readonly selected?: boolean;
  readonly variant?: ListRowVariant;
  readonly testID?: string;
  readonly on: () => void;
};

export type AnchoredMenuProps = {
  readonly anchor: MenuAnchor;
  readonly items: ReadonlyArray<AnchoredMenuItem>;
  readonly title?: string;
  readonly subtitle?: string;
  /** Alignment relative to `anchor` when `anchor.touchX` is absent. */
  readonly align?: "start" | "center" | "end";
  /** Dim the surface behind the menu. */
  readonly scrim?: boolean;
  /** Fired immediately when dismissal starts so triggers can animate back in sync. */
  readonly onClosing?: () => void;
  readonly onClose: () => void;
};

const MENU_MAX_WIDTH = 268;
const MENU_MIN_WIDTH = 180;
const ANCHOR_GAP = 6;
const SCRIM_OPACITY = 0.16;

function AnchoredMenuSurface({
  anchor,
  items,
  title,
  subtitle,
  align = "end",
  scrim = false,
  onClosing,
  onClose,
}: AnchoredMenuProps) {
  const colors = useColors();
  const reduced = useContext(ReducedMotion);
  const window = useWindowSize();
  const safe = useSafeAreaInsets();
  const [selectedKey, setSelectedKey] = useState<string>();

  const margin = spacing.md;
  const maxAvailableWidth = Math.max(
    MENU_MIN_WIDTH,
    window.width - safe.left - safe.right - margin * 2,
  );
  const width = Math.min(MENU_MAX_WIDTH, maxAvailableWidth);
  const minLeft = safe.left + margin;
  const maxLeft = Math.max(
    minLeft,
    window.width - safe.right - width - margin,
  );

  const fingerX =
    anchor.touchX !== undefined && Number.isFinite(anchor.touchX)
      ? anchor.touchX
      : undefined;
  const desiredLeft =
    fingerX !== undefined
      ? fingerX - width / 2
      : align === "start"
        ? anchor.x
        : align === "center"
          ? anchor.x + anchor.width / 2 - width / 2
          : anchor.x + anchor.width - width;
  const left = Math.max(minLeft, Math.min(desiredLeft, maxLeft));

  const originX =
    fingerX ??
    (align === "start"
      ? anchor.x
      : align === "center"
        ? anchor.x + anchor.width / 2
        : anchor.x + anchor.width);
  const shiftX = Math.max(
    -18,
    Math.min(18, (originX - (left + width / 2)) * 0.16),
  );

  const titleLines = title
    ? subtitle
      ? Math.max(1, Math.ceil(title.length / 26))
      : 1
    : 0;
  const subtitleLines = subtitle
    ? Math.max(1, Math.ceil(subtitle.length / 30))
    : 0;
  const headerHeight =
    title || subtitle ? 14 + titleLines * 20 + subtitleLines * 18 : 0;
  const chromeHeight = headerHeight + spacing.sm + 4;
  const contentHeight = items.length * 52 + Math.max(0, items.length - 1) * space.seam;
  const available = window.height - safe.top - safe.bottom - 2 * margin;
  const menuHeight = Math.min(available, chromeHeight + 6.5 * (52 + space.seam));
  const estimatedHeight = Math.min(menuHeight, chromeHeight + contentHeight);
  const scroll = contentHeight > menuHeight - chromeHeight;
  const below = anchor.y + anchor.height + ANCHOR_GAP;
  const fitsBelow = below + estimatedHeight <= window.height - safe.bottom - margin;
  const fitsAbove = anchor.y - ANCHOR_GAP - estimatedHeight >= safe.top + margin;
  const above = !fitsBelow && (fitsAbove || anchor.y > window.height / 2);
  const direction = above ? 1 : -1;

  const clampedTop = Math.max(
    safe.top + margin,
    Math.min(below, window.height - safe.bottom - estimatedHeight - margin),
  );
  const clampedBottom = Math.max(
    safe.bottom + margin,
    Math.min(
      window.height - anchor.y + ANCHOR_GAP,
      window.height - safe.top - estimatedHeight - margin,
    ),
  );

  const rootRef = useRef<ViewRef>(null);
  const scrimRef = useRef<ViewRef>(null);
  const cardRef = useRef<ViewRef>(null);
  const itemRefs = useRef<Array<ViewRef | null>>([]);
  const closingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onCloseRef = useRef(onClose);
  const onClosingRef = useRef(onClosing);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
    onClosingRef.current = onClosing;
  });

  useLayoutEffect(() => {
    const view = rootRef.current;
    if (!view) {
      return;
    }
    libraryStore.focusPopup(view, true);
    return () => libraryStore.focusPopup(view, false);
  }, []);

  useLayoutEffect(() => {
    const card = cardRef.current;
    const scrimView = scrimRef.current;
    if (!card) {
      return;
    }
    if (reduced) {
      card.opacity = 1;
      card.setScale(1, 1, 1);
      card.setTranslation(0, 0, 0);
      if (scrimView && scrim) {
        scrimView.opacity = SCRIM_OPACITY;
      }
      for (const rowNode of itemRefs.current) {
        if (rowNode) {
          rowNode.opacity = 1;
          rowNode.setTranslation(0, 0, 0);
        }
      }
      return;
    }

    const animators: Array<Animator> = [];
    if (scrimView && scrim) {
      scrimView.opacity = 0;
      const fade = tween(scrimView, timed.scrimIn, false, () => {
        scrimView.opacity = SCRIM_OPACITY;
      });
      if (fade) {
        animators.push(fade);
      }
    }

    card.opacity = 0;
    card.setScale(0.92, 0.82, 1);
    card.setTranslation(shiftX, direction * 12, 0);
    const enter = spring(card, springs.defaultSpatial, false, () => {
      card.opacity = 1;
      card.setScale(1, 1, 1);
      card.setTranslation(0, 0, 0);
    });
    if (enter) {
      animators.push(enter);
    }

    for (let index = 0; index < itemRefs.current.length; index++) {
      const rowNode = itemRefs.current[index];
      if (!rowNode) {
        continue;
      }
      rowNode.opacity = 0;
      rowNode.setTranslation(0, direction * 6, 0);
      const rowAnim = spring(
        rowNode,
        springs.fastSpatial,
        false,
        () => {
          rowNode.opacity = 1;
          rowNode.setTranslation(0, 0, 0);
        },
        index * (stagger.open * 0.5),
      );
      if (rowAnim) {
        animators.push(rowAnim);
      }
    }

    return () => {
      for (const animator of animators) {
        animator.stopAnimation(true);
      }
    };
  }, [direction, reduced, scrim, shiftX]);

  useEffect(
    () => () => {
      if (timerRef.current !== undefined) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const dismiss = useCallback(
    (selected?: { key: string; index: number; action: () => void }) => {
      if (closingRef.current) {
        return;
      }
      closingRef.current = true;
      onClosingRef.current?.();

      const finish = () => {
        onCloseRef.current();
        selected?.action();
      };

      const card = cardRef.current;
      if (reduced || !card) {
        finish();
        return;
      }

      if (selected) {
        setSelectedKey(selected.key);
        const rowNode = itemRefs.current[selected.index];
        if (rowNode) {
          rowNode.setScale(0.97, 0.97, 1);
          spring(rowNode, springs.fastSpatial, false, () => {
            rowNode.setScale(1, 1, 1);
          });
        }
      }

      const scrimView = scrimRef.current;
      if (scrimView && scrim) {
        tween(scrimView, timed.exitFast, false, () => {
          scrimView.opacity = 0;
        });
      }

      tween(card, timed.exitFast, false, () => {
        card.opacity = 0;
        card.setScale(0.95, 0.86, 1);
        card.setTranslation(shiftX * 0.5, direction * 8, 0);
      });

      timerRef.current = setTimeout(() => {
        timerRef.current = undefined;
        finish();
      }, exitMs(timed.exitFast));
    },
    [direction, reduced, scrim, shiftX],
  );

  useBackPress(() => {
    dismiss();
    return true;
  });

  const options = (
    <ListGroup>
      {items.map((item, index) => {
        const itemKey = item.key ?? `${index}:${item.label}`;
        return (
          <View
            key={itemKey}
            ref={(node) => {
              itemRefs.current[index] = node;
            }}
          >
            <ListRow
              label={item.label}
              icon={item.icon}
              variant={item.variant}
              testID={item.testID}
              selected={selectedKey ? selectedKey === itemKey : item.selected}
              on={() =>
                dismiss({ key: itemKey, index, action: item.on })
              }
            />
          </View>
        );
      })}
    </ListGroup>
  );

  return (
    <View ref={rootRef} layout={fillLayout}>
      <View
        ref={scrimRef}
        layout={fillLayout}
        style={{
          background: scrim ? colors.scrim : undefined,
          opacity: scrim ? (reduced ? SCRIM_OPACITY : 0) : 1,
        }}
      >
        <Tap layout={fillLayout} on={() => dismiss()} />
      </View>
      <View
        ref={cardRef}
        layout={{
          position: "absolute",
          left,
          width,
          padding: spacing.xs,
          borderWidth: HAIRLINE,
          ...(above ? { bottom: clampedBottom } : { top: clampedTop }),
        }}
        style={{
          background: colors.surfaceContainer,
          borderColor: colors.outlineVariant,
          cornerRadius: shape.largeIncreased,
          opacity: reduced ? 1 : 0,
          boxShadow: Application.supportsShadows
            ? [
                { offsetX: 0, offsetY: 6, blurRadius: 16, color: "#00000033" },
                { offsetX: 0, offsetY: 2, blurRadius: 4, color: "#00000024" },
              ]
            : undefined,
        }}
      >
        {title || subtitle ? (
          <View
            layout={{
              paddingHorizontal: 14,
              paddingTop: 8,
              paddingBottom: 6,
              gap: 2,
            }}
          >
            {title ? (
              <Label
                font={subtitle ? "titleSmall" : "labelMedium"}
                color={subtitle ? colors.onSurface : colors.onSurfaceVariant}
                lines={subtitle ? undefined : 1}
              >
                {title}
              </Label>
            ) : null}
            {subtitle ? (
              <Label font="bodySmall" muted>
                {subtitle}
              </Label>
            ) : null}
          </View>
        ) : null}
        {scroll ? (
          <View layout={{ height: menuHeight - chromeHeight }}>
            <ScrollView layout={{ flex: 1 }} contentInsetAdjustmentBehavior="never">
              <ScrollViewContent>{options}</ScrollViewContent>
            </ScrollView>
          </View>
        ) : options}
      </View>
    </View>
  );
}

export function AnchoredMenu(props: AnchoredMenuProps) {
  return (
    <Overlay>
      <AnchoredMenuSurface {...props} />
    </Overlay>
  );
}
