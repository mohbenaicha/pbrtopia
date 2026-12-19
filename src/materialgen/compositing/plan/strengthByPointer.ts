/** Clone R31: Strength (0-1) changes by half a percentage point per pixel of vertical travel with Alt held. */
export const STRENGTH_PER_PIXEL = 0.005;

/** Clone R31: the Strength after the pointer moved `up` pixels (negative for down), clamped to 0-1; a movement that is not finite changes nothing. */
export function strengthByPointer(strength: number, up: number): number {
  if (!Number.isFinite(up)) return strength;
  return Math.min(1, Math.max(0, strength + up * STRENGTH_PER_PIXEL));
}
