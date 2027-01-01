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
