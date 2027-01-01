import { useRef } from "react";
import type { PointerEvent } from "react";
import {
  cardPose,
  destination,
  dragDistance,
  stretch,
  stepSpring,
} from "../src/features/qr/deckMotion";
import { springs } from "../src/ui/theme/springs";
import { stackMotion } from "../src/app/navigation/motion";

// Sample the same damped springs as the native QR deck. Older browsers keep the CSS fallback.
export function applySprings() {
  const root = document.documentElement.style;
  root.setProperty("--stack-push", `${stackMotion.in_right.duration}ms`);
  root.setProperty("--stack-pop", `${stackMotion.out_right.duration}ms`);
  root.setProperty("--stack-depth", `${stackMotion.out_left.to}%`);
  root.setProperty("--stack-dim", String(stackMotion.out_left.alpha[1]));
  if (!CSS.supports("animation-timing-function", "linear(0,1)")) {
    return;
  }
  for (const [property, token] of [
    ["--fast", springs.fastSpatial],
    ["--spatial", springs.defaultSpatial],
  ] as const) {
    const samples = [0];
    let value = 0,
      velocity = 0;
    for (let frame = 1; frame <= 40; frame++) {
      const next = stepSpring(value, velocity, 1, token.duration / 40, token);
      value = next.value;
      velocity = next.velocity;
      samples.push(frame === 40 ? 1 : Number(value.toFixed(4)));
    }
    document.documentElement.style.setProperty(
      property,
      token.duration + "s linear(" + samples.join(",") + ")",
    );
  }
}

export function useSwipe(
  index: number,
  count: number,
  select: (index: number) => void,
) {
  const drag = useRef<{ x: number; start: number; position: number } | null>(
    null,
  );
  function reset(element: HTMLElement) {
    element.style.transition = "transform var(--spatial)";
    element.style.transform = "";
    drag.current = null;
  }
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (count < 2 || !event.isPrimary) {
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {
        x: event.clientX,
        start: event.timeStamp,
        position: index,
      };
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const gesture = drag.current;
      if (!gesture || !event.isPrimary) {
        return;
      }
      gesture.position = stretch(
        index - (event.clientX - gesture.x) / dragDistance,
        count - 1,
      );
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }
      const pose = cardPose(index - gesture.position);
      event.currentTarget.style.transition = "none";
      event.currentTarget.style.transform =
        "translateX(" +
        pose.x +
        "px) rotate(" +
        pose.rotation +
        "deg) scale(" +
        pose.scale +
        ")";
    },
    onPointerCancel(event: PointerEvent<HTMLDivElement>) {
      reset(event.currentTarget);
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const gesture = drag.current;
      if (!gesture || !event.isPrimary) {
        return;
      }
      const velocity =
        ((gesture.position - index) * 1000) /
        Math.max(50, event.timeStamp - gesture.start);
      const next = destination(index, gesture.position, velocity, count - 1);
      reset(event.currentTarget);
      if (next !== index) {
        select(next);
      }
    },
  };
}
