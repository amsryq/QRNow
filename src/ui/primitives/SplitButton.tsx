import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AnimationCurve,
  Application,
  View,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useBackPress, useWindowSize } from "../../host/native";
import { libraryStore } from "../../host/store";
import { Button, Glyph, Label, Tap, fillLayout, row, useColors } from "./kit";
import type { IconName } from "./kit";
import { ReducedMotion } from "./MotionPreference";
import { Overlay } from "./Overlay";

type Action = { label: string; icon?: IconName; on: () => void };
type Props = {
  primary?: Action;
  menuLabel: string;
  items: ReadonlyArray<Action>;
};
type Anchor = { x: number; y: number; width: number; height: number };

function Menu({
  anchor,
  items,
  close,
}: Pick<Props, "items"> & {
  anchor: Anchor;
  close: () => void;
}) {
  const colors = useColors();
  const reduced = useContext(ReducedMotion);
  const window = useWindowSize();
  const safe = useSafeAreaInsets();
  const width = Math.min(224, window.width - safe.left - safe.right - 24);
  const left = Math.max(
    safe.left + 12,
    Math.min(
      anchor.x + anchor.width - width,
      window.width - safe.right - width - 12,
    ),
  );
  const below = anchor.y + anchor.height + 4;
  const above =
    below + items.length * 52 + 16 > window.height - safe.bottom &&
    anchor.y > window.height / 2;
  const root = useRef<ViewRef>(null);
  const card = useRef<ViewRef>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const direction = above ? 1 : -1;

  useLayoutEffect(() => {
    const view = root.current;
    if (!view) {
      return;
    }
    libraryStore.focusPopup(view, true);
    return () => libraryStore.focusPopup(view, false);
  }, []);
  useLayoutEffect(() => {
    const view = card.current;
    if (!view || reduced) {
      return;
    }
    view.opacity = 0;
    view.setScale(0.96, 0.72, 1);
    view.setTranslation(4, direction * 10, 0);
    const enter = view.animateSpring(0.32, 0.88, () => {
      view.opacity = 1;
      view.setScale(1, 1, 1);
      view.setTranslation(0, 0, 0);
    });
    enter.startAnimation();
    return () => enter.stopAnimation(true);
  }, [direction, reduced]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function leave(action?: () => void) {
    if (timer.current !== undefined) {
      return;
    }
    const finish = () => {
      close();
      action?.();
    };
    const view = card.current;
    if (reduced || !view) {
      return finish();
    }
    view
      .animate(0.14, AnimationCurve.EaseIn, () => {
        view.opacity = 0;
        view.setScale(0.98, 0.78, 1);
        view.setTranslation(2, direction * 8, 0);
      })
      .startAnimation();
    timer.current = setTimeout(finish, 140);
  }
  useBackPress(() => {
    leave();
    return true;
  });

  return (
    <View ref={root} layout={fillLayout}>
      <Tap layout={fillLayout} on={() => leave()} />
      <View
        ref={card}
        layout={{
          position: "absolute",
          left,
          width,
          padding: 4,
          gap: 2,
          ...(above
            ? { bottom: window.height - anchor.y + 4 }
            : { top: below }),
        }}
        style={{
          background: colors.mist,
          cornerRadius: 20,
          boxShadow: Application.supportsShadows
            ? [
                { offsetX: 0, offsetY: 3, blurRadius: 8, color: "#00000030" },
                { offsetX: 0, offsetY: 1, blurRadius: 2, color: "#00000024" },
              ]
            : undefined,
        }}
      >
        {items.map(({ label, icon, on }) => (
          <Tap
            key={label}
            label={label}
            feedback="row"
            on={() => leave(on)}
            layout={{
              ...row,
              minHeight: 48,
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
            style={{ cornerRadius: 16, background: colors.surface }}
          >
            <Label font="item" grow>
              {label}
            </Label>
            {icon && <Glyph name={icon} size={20} color={colors.ink} />}
          </Tap>
        ))}
      </View>
    </View>
  );
}

export function SplitButton({ primary, menuLabel, items }: Props) {
  const colors = useColors();
  const reduced = useContext(ReducedMotion);
  const [anchor, setAnchor] = useState<Anchor>();
  const trigger = useRef<ViewRef>(null);
  const expanded = !!anchor;
  const segmented = !!primary;
  useLayoutEffect(() => {
    const view = trigger.current;
    if (!view || !segmented) {
      return;
    }
    const radius = expanded ? 24 : 10;
    if (reduced || view.cornerRadius === radius) {
      view.cornerRadius = radius;
      return;
    }
    const morph = view.animateSpring(0.26, 0.82, () => {
      view.cornerRadius = radius;
    });
    morph.startAnimation();
    return () => morph.stopAnimation(true);
  }, [expanded, segmented, reduced]);
  return (
    <View layout={{ flexDirection: "row", gap: 3 }}>
      {primary && <Button {...primary} variant="primary" segment="start" />}
      <View
        ref={trigger}
        layout={{ width: primary ? 40 : 48, height: 48, overflow: "hidden" }}
        style={{ cornerRadius: primary ? 10 : 24 }}
      >
        <Tap
          label={menuLabel}
          feedback="pill"
          on={() => setAnchor(trigger.current?.getFrameInWindow())}
          layout={{ flex: 1, justifyContent: "center", alignItems: "center" }}
          style={{
            background: expanded ? colors.selected : colors.surface,
            cornerRadius: 24,
            maskedCorners: primary ? ["topRight", "bottomRight"] : undefined,
          }}
        >
          <Glyph
            name="EllipsisVertical"
            size={24}
            color={expanded ? colors.blue : colors.ink}
          />
        </Tap>
      </View>
      {anchor && (
        <Overlay>
          <Menu
            anchor={anchor}
            items={items}
            close={() => setAnchor(undefined)}
          />
        </Overlay>
      )}
    </View>
  );
}
