import {
  GestureRecognizerState,
  PanGestureRecognizer,
  View,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useContext, useLayoutEffect, useMemo, useRef } from "react";
import { useApp } from "../../app/AppProvider";
import type { SavedQr } from "../../types/models";
import { inspectQrPayload } from "./metadata";
import { haptic, libraryStore } from "../../native/store";
import { springs } from "../../ui/theme/motion";
import { useMessages } from "../../i18n/Localization";
import { fillLayout } from "../../ui/theme/layout";
import { Label } from "../../ui/components/Label";
import { useColors } from "../../ui/theme/ThemeProvider";
import { ReducedMotion } from "../../ui/components/MotionPreference";
import { QrPreview, QR_CARD_RADIUS, QrCardFrame } from "./QrPreview";
import {
  cardPose,
  cardWidth,
  clamp,
  destination,
  dragDistance,
  stretch,
  stepSpring,
} from "./deckMotion";

export function useDeck(
  index: number,
  count: number,
  select: (i: number) => void,
  hint: boolean,
) {
  const reduced = useContext(ReducedMotion);
  const cards = useRef(new Map<number, ViewRef>());
  const dims = useRef(new Map<number, ViewRef>());
  const selected = useRef(index);
  const change = useRef(select);
  useLayoutEffect(() => {
    change.current = select;
  });

  const motion = useMemo(() => {
    let pos = 0,
      target = pos,
      speed = 0,
      last = 0;
    let frame: number | undefined;

    let timer: ReturnType<typeof setTimeout> | undefined;
    function paint() {
      cards.current.forEach((view, i) => {
        const pose = cardPose(i - pos);
        view.setTranslation(pose.x, 0, pose.depth / 100);
        view.setRotation(pose.rotation);
        view.setScale(pose.scale, pose.scale, 1);
        view.opacity = pose.opacity;
        const dim = dims.current.get(i);
        if (dim) {
          dim.opacity = pose.dim;
        }
      });
      const next = clamp(Math.round(pos), 0, Math.max(0, count - 1));
      if (next !== selected.current) {
        selected.current = next;
        change.current(next);
      }
    }
    function stop() {
      clearTimeout(timer);
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
      frame = undefined;
    }
    function tick(now: number) {
      const dt = clamp((now - last) / 1000, 0, 0.064);
      last = now;
      const next = stepSpring(pos, speed, target, dt, springs.defaultSpatial);
      pos = next.value;
      speed = next.velocity;
      if (next.idle) {
        frame = undefined;
      } else {
        frame = requestAnimationFrame(tick);
      }
      paint();
    }
    function go(i: number, velocity = speed) {
      stop();
      target = i;
      speed = velocity;
      if (reduced) {
        pos = target;
        speed = 0;
        paint();
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    const pan = new PanGestureRecognizer();
    let start = pos;
    pan.gestureRecognizerShouldBegin = (gesture, view) => {
      const { x, y } = gesture.translation(view);
      if (Math.abs(x) <= Math.abs(y)) {
        return false;
      }
      stop();
      start = pos;
      speed = 0;
      return true;
    };
    pan.onPan = (gesture, view) => {
      const drag = stretch(
        start - gesture.translation(view).x / dragDistance,
        count - 1,
      );
      if (
        gesture.state === GestureRecognizerState.Ended ||
        gesture.state === GestureRecognizerState.Cancelled
      ) {
        const velocity = -gesture.velocity(view).x / dragDistance;
        const next = destination(start, drag, velocity, count - 1);
        if (gesture.state === GestureRecognizerState.Ended && next !== Math.round(start)) {
          haptic("selection");
        }
        go(next, velocity);
      } else if (!reduced) {
        pos = drag;
        paint();
      }
    };
    return {
      go(i: number) {
        if (i !== selected.current) {
          haptic("selection");
        }
        go(i);
      },
      paint,
      stop,
      gestures: count > 1 ? [pan] : [],
      reset(i: number) {
        stop();
        pos = target = selected.current = i;
        speed = 0;
        paint();
        if (hint && count > 1 && !i && !reduced) {
          timer = setTimeout(() => {
            go(0.22);
            timer = setTimeout(() => go(0), 260);
          }, 900);
        }
      },
    };
  }, [count, hint, reduced]);
  useLayoutEffect(() => {
    motion.reset(selected.current);
    return motion.stop;
  }, [motion]);
  useLayoutEffect(() => {
    if (selected.current !== index) {
      motion.reset(index);
    } else {
      motion.paint();
    }
  });
  return { cards, dims, ...motion };
}

export function QrDeck({
  items,
  index,
  motion,
}: {
  items: Array<SavedQr>;
  index: number;
  motion: ReturnType<typeof useDeck>;
}) {
  const { engine, tell, sheets } = useApp();
  const c = useColors();
  const messages = useMessages();
  return (
    <View
      layout={{ height: 334, alignItems: "center" }}
      gestureRecognizers={motion.gestures}
    >
      {items.map((item, i) => {
        if (Math.abs(i - index) > 3) {
          return null;
        }
        const { code, providerInfo } = inspectQrPayload(
          item.payload,
          item.providerOverride,
        );
        return (
          <QrCardFrame
            key={item.id}
            frameRef={(node) => {
              if (node) {
                motion.cards.current.set(i, node);
                libraryStore.setAccessibilityHidden(node, i !== index);
              } else {
                motion.cards.current.delete(i);
              }
            }}
            layout={{ position: "absolute", top: 8, width: cardWidth }}
          >
            {code?.verdict === "eligible" ? (
              <QrPreview
                deck
                raw={item.payload}
                name={
                  item.qrNameOverride ||
                  code.qrName ||
                  messages.sheets.recent.unknown
                }
                provider={providerInfo}
                renderQr={engine.renderQr}
                notice={tell}
                onExpand={() =>
                  i === index
                    ? sheets.openSheet({
                        kind: "qr",
                        qrId: item.id,
                        view: "preview",
                      })
                    : motion.go(i)
                }
              />
            ) : (
              <Label>{messages.sheets.entry.qrUnavailable}</Label>
            )}
            <View
              isUserInteractionEnabled={false}
              ref={(node) => {
                if (node) {
                  motion.dims.current.set(i, node);
                } else {
                  motion.dims.current.delete(i);
                }
              }}
              layout={fillLayout}
              style={{
                background: c.scrim,
                cornerRadius: QR_CARD_RADIUS,
                opacity: 0,
              }}
            />
          </QrCardFrame>
        );
      })}
    </View>
  );
}
