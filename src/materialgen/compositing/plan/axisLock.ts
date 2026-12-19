import { isResizeGesture } from './resizeByPointer';

export interface LockPoint {
  x: number;
  y: number;
}

export type LockAxis = 'x' | 'y';

export interface AxisLock {
  readonly last: LockPoint;
  /** The direction the movement is read as now; null until the first reading. */
  readonly axis: LockAxis | null;
  /** Net and path movement since the last reading. */
  readonly stretch: { readonly x: number; readonly y: number; readonly length: number };
}

/** Net movement, in pixels, before the first reading (Projection R24). */
export const LOCK_PX = 4;
/** After that the direction is read once per stretch of this much path (Projection R24). */
export const BIN_PX = 8;
/** The direction switches only when the other side of a stretch is this many times the current one. */
export const SWITCH_RATIO = 2;

const NO_STRETCH = { x: 0, y: 0, length: 0 } as const;

const isFinitePoint = (point: LockPoint): boolean => Number.isFinite(point.x) && Number.isFinite(point.y);

/** Movement along an axis, right and up positive. */
const along = (axis: LockAxis, x: number, y: number): number => (axis === 'x' ? x : -y);

export function beginAxisLock(point: LockPoint): AxisLock {
  return { last: point, axis: null, stretch: NO_STRETCH };
}

function readDirection(lock: AxisLock, stretch: AxisLock['stretch'], step: LockPoint): { axis: LockAxis | null; delta: number; stretch: AxisLock['stretch'] } {
  if (lock.axis === null) {
    if (Math.max(Math.abs(stretch.x), Math.abs(stretch.y)) < LOCK_PX) return { axis: null, delta: 0, stretch };
    const axis = Math.abs(stretch.x) >= Math.abs(stretch.y) ? 'x' : 'y';
    return { axis, delta: along(axis, stretch.x, stretch.y), stretch: NO_STRETCH };
  }
  const delta = along(lock.axis, step.x, step.y);
  if (stretch.length < BIN_PX) return { axis: lock.axis, delta, stretch };
  const other = lock.axis === 'x' ? 'y' : 'x';
  const current = Math.abs(lock.axis === 'x' ? stretch.x : stretch.y);
  const across = Math.abs(other === 'x' ? stretch.x : stretch.y);
  if (across > 0 && across >= SWITCH_RATIO * current) return { axis: other, delta: along(other, stretch.x, stretch.y), stretch: NO_STRETCH };
  return { axis: lock.axis, delta, stretch: NO_STRETCH };
}

/**
 * Push / pull R10, clone R31: reads which way the user means to move, as Projection does (its R24). The first reading comes once the net
 * movement passes LOCK_PX (the larger side wins, a tie goes to x). After that each stretch of BIN_PX of path is read on its own, and the
 * direction changes only when the other side is SWITCH_RATIO times the current one. Only movement along the current axis counts, right and
 * up positive. A point that is not finite changes nothing.
 */
export function advanceAxisLock(lock: AxisLock, point: LockPoint): { lock: AxisLock; axis: LockAxis | null; delta: number } {
  if (!isFinitePoint(point)) return { lock, axis: null, delta: 0 };
  const dx = point.x - lock.last.x;
  const dy = point.y - lock.last.y;
  const stretch = { x: lock.stretch.x + dx, y: lock.stretch.y + dy, length: lock.stretch.length + Math.hypot(dx, dy) };
  const read = readDirection(lock, stretch, { x: dx, y: dy });
  return { lock: { last: point, axis: read.axis, stretch: read.stretch }, axis: read.axis, delta: read.delta };
}

export interface AxisMove {
  axis: LockAxis;
  delta: number;
}

export interface AltAxisAnchor {
  /** One Alt movement (no button, no Shift, no Ctrl): the travel along the axis it is read as, or null for the first one (it only sets the anchor), a pause or not the gesture. */
  move(event: { altKey: boolean; ctrlKey: boolean; shiftKey: boolean; buttons: number; clientX: number; clientY: number }, drawing: boolean): AxisMove | null;
  reset(): void;
}

/** Clone R31: the Alt hover gesture of the Clone tool, with the axis lock, so Size or Scale (sideways) and Strength (up or down) never mix. */
export function createAltAxisAnchor(): AltAxisAnchor {
  let lock: AxisLock | null = null;
  return {
    move(event, drawing) {
      const point = { x: event.clientX, y: event.clientY };
      if (!isResizeGesture(event) || drawing) {
        lock = null;
        return null;
      }
      if (lock === null) {
        lock = beginAxisLock(point);
        return null;
      }
      const step = advanceAxisLock(lock, point);
      lock = step.lock;
      return step.axis === null || step.delta === 0 ? null : { axis: step.axis, delta: step.delta };
    },
    reset: () => { lock = null; },
  };
}
