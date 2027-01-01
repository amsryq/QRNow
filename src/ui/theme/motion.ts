import { AnimationCurve } from "nitro-ui-renderer";
import type { Animator, ViewRef } from "nitro-ui-renderer";

import type { SpringToken } from "./springs";
export { springs, springToken } from "./springs";
export type { SpringToken } from "./springs";

export type TimedToken = {
  readonly duration: number;
  readonly curve: AnimationCurve;
};

/** Timed exits keep unmount timers in step with the animation. */
export const timed = {
  stateFade: { duration: 0.1, curve: AnimationCurve.EaseOut },
  exitFast: { duration: 0.15, curve: AnimationCurve.EaseIn },
  exitSheet: { duration: 0.175, curve: AnimationCurve.EaseIn },
  scrimIn: { duration: 0.2, curve: AnimationCurve.EaseOut },
} as const satisfies Record<string, TimedToken>;

export const stagger = {
  open: 0.045,
  close: 0.035,
} as const;

/** Runs `changes` on a spring, or applies them immediately for reduced motion. */
export function spring(
  view: ViewRef,
  token: SpringToken,
  reduced: boolean,
  changes: () => void,
  delay?: number,
): Animator | undefined {
  if (reduced) {
    changes();
    return undefined;
  }
  const animator = view.animateSpring(
    token.duration,
    token.dampingRatio,
    changes,
  );
  animator.startAnimation(delay);
  return animator;
}

/** Runs `changes` on a timed curve, or applies them immediately for reduced motion. */
export function tween(
  view: ViewRef,
  token: TimedToken,
  reduced: boolean,
  changes: () => void,
  delay?: number,
): Animator | undefined {
  if (reduced) {
    changes();
    return undefined;
  }
  const animator = view.animate(token.duration, token.curve, changes);
  animator.startAnimation(delay);
  return animator;
}

/** Milliseconds for an unmount timer that follows a timed exit. */
export function exitMs(token: TimedToken): number {
  return Math.round(token.duration * 1000) + 10;
}
