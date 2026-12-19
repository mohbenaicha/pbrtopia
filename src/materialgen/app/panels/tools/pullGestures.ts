import type { ShortcutSet } from '@shared/viewport';
import { computeStroke, MAX_STROKES, type PullStart, type PullStroke } from '@mat/imageops';
import { advanceAxisLock, beginAxisLock, type AxisLock } from '@mat/compositing';
import type { PaintHost } from '@mat/preview';
import type { createPullPlane } from './pullPlane';

export const PULL_SHORTCUTS: ShortcutSet = {
  id: 'push-pull',
  entries: [
    { keys: 'Left-drag', action: 'Push / pull' },
    { keys: 'Alt + move sideways', action: 'Change brush radius' },
    { keys: 'Alt + move up / down', action: 'Change strength' },
    { keys: 'Right-drag', action: 'Rotate the view' },
    { keys: 'Scroll', action: 'Zoom' },
    { keys: 'Ctrl + Z', action: 'Undo' },
    { keys: 'Ctrl + Shift + Z', action: 'Redo' },
    { keys: 'Esc', action: 'Cancel' },
  ],
};

interface Point { x: number; y: number }
export interface PullBrush { radius: number; strength: number; detail: number }
type Adjustment = 'radius' | 'strength';
type Plane = ReturnType<typeof createPullPlane>;

/** R10: the brush after `amount` pixels of travel along the axis of `setting` (right or up positive), clamped to the slider bounds. Not rounded: the gesture rounds when it publishes. */
export function adjustPullBrush(brush: PullBrush, setting: Adjustment, amount: number): PullBrush {
  return setting === 'radius'
    ? { ...brush, radius: Math.max(4, Math.min(120, brush.radius + amount)) }
    : { ...brush, strength: Math.max(5, Math.min(100, brush.strength + amount * .5)) };
}

const rounded = (brush: PullBrush): PullBrush => ({ ...brush, radius: Math.round(brush.radius), strength: Math.round(brush.strength) });

export function picturePoint(point: Point, tile: Point): Point {
  return { x: point.x - tile.x, y: 1 - (point.y - tile.y) };
}

interface PullInput {
  brush: PullBrush;
  strokes: readonly PullStroke[];
  blocked: boolean;
  change(brush: PullBrush): void;
  drag(active: boolean): void;
  append(stroke: PullStroke): void;
  interrupt(): void;
}

/** Snapshot primary gestures on press. Modifier-only motion also works, as in Projection. */
export function attachPullGestures(host: PaintHost, plane: Plane, input: () => PullInput) {
  const { element, scene } = host;
  const { surface, guides } = plane;
  let pointer: number | null = null;
  let start: (PullStart & { tile: Point }) | null = null;
  let adjustment: { lock: AxisLock; brush: PullBrush } | null = null; // brush: the unrounded values the travel adds to
  let last: Point | null = null;
  let lastStroke: PullStroke | null = null;
  const previous = scene.orbitFilter();
  const cursor = element.style.cursor;
  scene.setOrbitFilter({ ignoresPointer: (e) => e.button === 0 && e.pointerType !== 'touch', ignoresWheel: () => false });
  element.style.cursor = 'crosshair';

  // Convert horizontal screen pixels into picture coordinates at this point's depth and tiling.
  const radiusAt = (point: Point, radius: number): number => {
    const { tilingX, tilingY } = scene.paintSurface();
    const x = point.x / tilingX - .5;
    const y = point.y / tilingY - .5;
    const z = surface.liftAt(point);
    const a = scene.planePoint(x, y, z);
    const b = scene.planePoint(x + .001, y, z);
    const rect = element.getBoundingClientRect();
    const pixels = a && b ? Math.hypot((a.ndcX - b.ndcX) * rect.width, (a.ndcY - b.ndcY) * rect.height) * 500 : rect.width;
    return Math.min(1, radius * tilingX / Math.max(1, pixels));
  };
  const guide = (brush = input().brush): void => {
    guides.show(last, start?.radius ?? (last ? radiusAt(last, brush.radius) : 0), lastStroke);
  };
  const anchor = (e: PointerEvent) => ({ lock: beginAxisLock({ x: e.clientX, y: e.clientY }), brush: input().brush });
  const down = (e: PointerEvent): void => {
    if (pointer !== null || e.pointerType === 'touch' || !e.isPrimary || input().blocked) return;
    adjustment = null;
    if (e.button !== 0) { last = null; guide(); return; }
    last = surface.pointAt(e);
    if (e.altKey) adjustment = anchor(e);
    else {
      if (!last || input().strokes.length >= MAX_STROKES) return;
      const tile = { x: Math.floor(last.x), y: Math.floor(last.y) };
      const { radius, strength, detail } = input().brush;
      start = { ...picturePoint(last, tile), tile, radius: radiusAt(last, radius), strength, detail };
    }
    pointer = e.pointerId;
    element.setPointerCapture(pointer);
    input().drag(true);
    guide();
  };
  const updateStroke = (hit: Point): void => {
    if (!start) return;
    const p = picturePoint(hit, start.tile);
    lastStroke = computeStroke(start, p.x, p.y);
    const strokes = input().strokes;
    plane.preview(lastStroke ? [...strokes, lastStroke] : strokes);
  };
  const move = (e: PointerEvent): void => {
    if (input().blocked || e.pointerType === 'touch' || !e.isPrimary || (pointer !== null && pointer !== e.pointerId)) return;
    if (pointer === null && e.buttons) return;
    last = surface.pointAt(e, start !== null); // R12: a held drag keeps tracking past the Plane's edge
    if (start) {
      if (last) updateStroke(last);
      guide();
      return;
    }
    if (pointer !== null ? adjustment === null : !e.altKey) {
      adjustment = null;
      guide();
      return;
    }
    adjustment ??= anchor(e);
    const step = advanceAxisLock(adjustment.lock, { x: e.clientX, y: e.clientY });
    const brush = step.axis === null ? adjustment.brush : adjustPullBrush(adjustment.brush, step.axis === 'x' ? 'radius' : 'strength', step.delta);
    adjustment = { lock: step.lock, brush };
    input().change(rounded(brush));
    guide(rounded(brush));
  };
  const finish = (e?: PointerEvent): void => {
    if (pointer === null || (e && pointer !== e.pointerId)) return;
    const accept = e?.type === 'pointerup' && !input().blocked;
    if (start && accept) {
      last = surface.pointAt(e, true);
      if (last) updateStroke(last);
    }
    if (start && accept && lastStroke) input().append(lastStroke);
    else if (start) plane.settle(input().strokes);
    pointer = null;
    adjustment = null;
    start = null;
    lastStroke = null;
    input().drag(false);
    guide();
  };
  const leave = (): void => {
    if (pointer === null) { adjustment = null; last = null; guide(); }
  };
  const reset = (): void => { finish(); leave(); };
  const releaseModifier = (e: KeyboardEvent): void => {
    if (pointer === null && (e.key === 'Alt' || e.key === 'Shift')) adjustment = null;
  };
  const lost = (e: Event): void => { e.preventDefault(); input().interrupt(); };
  const events = new AbortController();
  const options = { signal: events.signal };
  element.addEventListener('pointerdown', down, options);
  element.addEventListener('pointermove', move, options);
  element.addEventListener('pointerup', finish, options);
  element.addEventListener('pointercancel', finish, options);
  element.addEventListener('lostpointercapture', finish, options);
  element.addEventListener('pointerleave', leave, options);
  element.addEventListener('webglcontextlost', lost, options);
  window.addEventListener('keyup', releaseModifier, options);
  window.addEventListener('blur', reset, options);
  const unfollow = scene.onValuesChange(() => guide());
  return {
    refresh: () => guide(),
    dispose() {
      events.abort();
      unfollow();
      if (pointer !== null && element.hasPointerCapture(pointer)) element.releasePointerCapture(pointer);
      scene.setOrbitFilter(previous);
      element.style.cursor = cursor;
      plane.dispose();
    },
  };
}
