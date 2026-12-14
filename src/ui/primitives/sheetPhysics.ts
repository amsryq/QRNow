export const SHEET_EXIT_MS = 210;

export function shouldDismiss(
  offset: number,
  velocity: number,
  height: number,
) {
  if (offset < 12 || velocity < -350) {
    return false;
  }
  return (
    velocity > 950 ||
    offset + Math.max(0, velocity) * 0.12 >= Math.min(180, height * 0.36)
  );
}
