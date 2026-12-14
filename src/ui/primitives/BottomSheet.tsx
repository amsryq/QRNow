import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AnimationCurve,
  GestureRecognizerState,
  PanGestureRecognizer,
  ScrollView,
  ScrollViewContent,
  View,
  useKeyboardInset,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { Animator, ViewRef } from "nitro-ui-renderer";
import { radii } from "../../theme/tokens";
import { fill, Glyph, Label, row, Tap, useColors } from "./kit";
import { SHEET_EXIT_MS, shouldDismiss } from "./sheetPhysics";

type Props = {
  contentKey?: string;
  title: string;
  closing: boolean;
  onClose: () => void;
  children: ReactNode;
};

function move(panel: ViewRef, shade: ViewRef, y: number, height: number) {
  panel.setTranslation(0, y, 0);
  shade.opacity = Math.max(0, 1 - y / height);
}

export function BottomSheet({
  contentKey,
  title,
  closing,
  onClose,
  children,
}: Props) {
  const c = useColors();
  const safe = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const panel = useRef<ViewRef>(null);
  const shade = useRef<ViewRef>(null);
  const header = useRef<ViewRef>(null);
  const body = useRef<ViewRef>(null);
  const motion = useRef<Animator | null>(null);
  const [height, setHeight] = useState<number>();

  // Measure the unconstrained scroll content, even when the viewport is capped.
  useLayoutEffect(() => {
    if (closing) {
      return;
    }
    let active = true;
    let frame = requestAnimationFrame(measure);
    function measure() {
      if (!active) {
        return;
      }
      const top = header.current?.getFrame().height;
      const content = body.current?.getFrame().height;
      if (top && content) {
        const next = Math.ceil(top + content);
        setHeight((prev) => (prev === next ? prev : next));
      } else {
        frame = requestAnimationFrame(measure);
      }
    }
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [closing, contentKey, children]);

  const measured = height !== undefined;
  useLayoutEffect(() => {
    const surface = panel.current;
    const backdrop = shade.current;
    if (!surface || !backdrop || !measured) {
      return;
    }
    // Android resolves image visibility on layout. Let the sized sheet lay out
    // in its resting position before moving it below the viewport.
    function animate(view: ViewRef, scrim: ViewRef) {
      const distance = Math.max(1, view.getFrame().height);
      if (closing) {
        motion.current = view.animate(
          SHEET_EXIT_MS / 1000,
          AnimationCurve.EaseIn,
          () => move(view, scrim, distance, distance),
        );
      } else {
        move(view, scrim, distance, distance);
        view.opacity = 1;
        motion.current = view.animateSpring(0.32, 0.94, () =>
          move(view, scrim, 0, distance),
        );
      }
      motion.current.startAnimation();
    }
    let frame: number | undefined;
    if (closing) {
      animate(surface, backdrop);
    } else {
      frame = requestAnimationFrame(() => animate(surface, backdrop));
    }
    return () => {
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
      motion.current?.stopAnimation(true);
      motion.current = null;
    };
  }, [closing, measured]);

  const gestures = useMemo(() => {
    const pan = new PanGestureRecognizer();
    pan.maximumNumberOfTouches = 1;
    pan.gestureRecognizerShouldBegin = (g, view) => {
      const { x, y } = g.translation(view);
      return y > Math.abs(x);
    };
    pan.onPan = (g, view) => {
      const surface = panel.current;
      const backdrop = shade.current;
      if (!surface || !backdrop) {
        return;
      }
      const distance = Math.max(1, surface.getFrame().height);
      const offset = Math.min(distance, Math.max(0, g.translation(view).y));
      if (g.state === GestureRecognizerState.Began) {
        motion.current?.stopAnimation(true);
        motion.current = null;
      }
      if (
        g.state === GestureRecognizerState.Began ||
        g.state === GestureRecognizerState.Changed
      ) {
        move(surface, backdrop, offset, distance);
      } else if (
        g.state === GestureRecognizerState.Ended &&
        shouldDismiss(offset, g.velocity(view).y, distance)
      ) {
        onClose();
      } else {
        motion.current = surface.animateSpring(0.26, 0.9, () =>
          move(surface, backdrop, 0, distance),
        );
        motion.current.startAnimation();
      }
    };
    return [pan];
  }, [onClose]);

  return (
    <View
      layout={{
        ...fill,
        justifyContent: "flex-end",
        paddingTop: safe.top + 12,
        paddingBottom: keyboard,
      }}
    >
      <Tap on={onClose} layout={fill}>
        <View
          ref={shade}
          layout={fill}
          style={{ background: c.scrim, opacity: 0 }}
        />
      </Tap>
      <View
        ref={panel}
        isUserInteractionEnabled={!closing}
        layout={{
          height: height ?? "100%",
          maxHeight: "100%",
          overflow: "hidden",
        }}
        style={{
          background: c.paper,
          opacity: 0,
          cornerRadius: radii.sheet,
          maskedCorners: ["topLeft", "topRight"],
          cornerCurve: "continuous",
        }}
      >
        <View
          ref={header}
          layout={{
            paddingHorizontal: 20,
            paddingBottom: 12,
            paddingTop: 10,
            gap: 8,
          }}
          gestureRecognizers={gestures}
        >
          <View
            layout={{ alignSelf: "center", width: 38, height: 5 }}
            style={{
              cornerRadius: radii.handle,
              background: c.secondary,
              opacity: 0.35,
            }}
          />
          <View layout={row}>
            <Label font="brand" grow>
              {title}
            </Label>
            <Tap
              on={onClose}
              layout={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                marginRight: -6,
              }}
            >
              <View
                layout={{ padding: 7 }}
                style={{ background: c.mist, cornerRadius: 17 }}
              >
                <Glyph name="X" size={19} />
              </View>
            </Tap>
          </View>
        </View>
        <ScrollView key={contentKey} contentInsetAdjustmentBehavior="never">
          <ScrollViewContent>
            <View
              ref={body}
              layout={{
                paddingHorizontal: 20,
                paddingBottom: 24 + safe.bottom,
              }}
            >
              {children}
            </View>
          </ScrollViewContent>
        </ScrollView>
      </View>
    </View>
  );
}
