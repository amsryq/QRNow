export const cardWidth = 236;
export const dragDistance = cardWidth * 0.62 * Math.PI;
export const clamp = (x: number, min: number, max: number) =>
  Math.min(max, Math.max(min, x));

export function cardPose(offset: number) {
  const a = Math.abs(offset);
  const wave = Math.sign(offset) * Math.sin(Math.PI * Math.min(a, 1));
  return {
    x: wave * cardWidth * 0.62 + 22 * clamp(offset, -2, 2),
    rotation: wave * 4,
    scale: 1 - 0.07 * Math.min(a, 2.6),
    opacity: clamp(1 - (a - 2) / 0.6, 0, 1),
    depth: Math.round(1000 - a * 100),
    dim: Math.min(a, 2) * 0.12,
  };
}

export function stretch(position: number, last: number) {
  const edge = clamp(position, 0, last);
  const over = position - edge;
  return edge + (0.3 * over) / (1 + Math.abs(over));
}

export function destination(
  start: number,
  position: number,
  velocity: number,
  last: number,
) {
  const base = Math.round(start);
  let target = Math.round(position + velocity * 0.12);
  if (target === base) {
    const moved = position - start;
    if (moved > 0.12 || velocity > 1.2) {
      target++;
    } else if (moved < -0.12 || velocity < -1.2) {
      target--;
    }
  }
  return clamp(clamp(target, base - 1, base + 1), 0, last);
}

// The deck's rotation and translation are nonlinear functions of one spring.
export function stepSpring(
  value: number,
  velocity: number,
  target: number,
  dt: number,
  token: { stiffness: number; dampingRatio: number },
) {
  const steps = Math.max(1, Math.ceil(dt / 0.004));
  const step = dt / steps;
  const damping = 2 * token.dampingRatio * Math.sqrt(token.stiffness);
  for (let i = 0; i < steps; i++) {
    velocity +=
      (-token.stiffness * (value - target) - damping * velocity) * step;
    value += velocity * step;
  }
  const idle = Math.abs(value - target) < 0.0004 && Math.abs(velocity) < 0.004;
  return { value: idle ? target : value, velocity: idle ? 0 : velocity, idle };
}
