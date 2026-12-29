import { AnimationCurve } from "nitro-ui-renderer";
import type { Animator, ViewRef } from "nitro-ui-renderer";

export type SpringToken = {
  readonly stiffness: number;
  readonly dampingRatio: number;
  /** Duration argument for `view.animateSpring`. */
  readonly duration: number;
};

/**
 * NitroUI derives spring stiffness from the duration argument:
 * `stiffness = (4.6 / (dampingRatio * duration))^2` (HybridAnimator.kt).
 * Invert it so each token reproduces the M3 stiffness exactly.
 */
export function springToken(
  stiffness: number,
  dampingRatio: number,
): SpringToken {
  const damped = Math.max(dampingRatio, 0.05);
  return {
    stiffness,
    dampingRatio,
    duration: 4.6 / (damped * Math.sqrt(stiffness)),
  };
}

/** M3 Expressive motion scheme, matching md3.io and Compose MotionScheme. */
export const springs = {
  fastSpatial: springToken(800, 0.6),
  defaultSpatial: springToken(380, 0.8),
  slowSpatial: springToken(200, 0.8),
  fastEffects: springToken(3800, 1),
  defaultEffects: springToken(1600, 1),
  slowEffects: springToken(800, 1),
  standardFastSpatial: springToken(1400, 0.9),
  standardDefaultSpatial: springToken(700, 0.9),
} as const;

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
