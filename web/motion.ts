import { stepSpring } from "../src/features/qr/deckMotion";
import { springs } from "../src/ui/theme/springs";
import { stackMotion } from "../src/app/navigation/motion";

export function prefersReducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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
    let value = 0;
    let velocity = 0;
    for (let frame = 1; frame <= 40; frame++) {
      const next = stepSpring(value, velocity, 1, token.duration / 40, token);
      value = next.value;
      velocity = next.velocity;
      samples.push(frame === 40 ? 1 : Number(value.toFixed(4)));
    }
    root.setProperty(
      property,
      token.duration + "s linear(" + samples.join(",") + ")",
    );
  }
}
