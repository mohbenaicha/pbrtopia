// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { adjustPullBrush, picturePoint, attachPullGestures, PULL_SHORTCUTS } from '@mat/app/panels/tools/pullGestures';

it('R9 converts the Plane vertical axis once and preserves travel across tile seams', () => {
  expect(picturePoint({x:1.25,y:2.75},{x:1,y:2})).toEqual({x:.25,y:.25});
  expect(picturePoint({x:2.25,y:1.75},{x:1,y:2})).toEqual({x:1.25,y:1.25});
});
it('R10 Alt sideways only changes radius and Alt up or down only strength, clamped', () => {
  const brush = {radius:28,strength:85,detail:75};
  expect(adjustPullBrush(brush,'radius',20)).toEqual({...brush,radius:48});
  expect(adjustPullBrush(brush,'strength',10)).toEqual({...brush,strength:90});
  expect(adjustPullBrush(brush,'strength',-60).strength).toBe(55);
  expect(adjustPullBrush(brush,'radius',-500).radius).toBe(4);
  expect(adjustPullBrush(brush,'radius',500).radius).toBe(120);
  expect(adjustPullBrush(brush,'strength',500).strength).toBe(100);
  expect(adjustPullBrush(brush,'strength',-500).strength).toBe(5);
});
it('R10 the panel shortcut list names Alt for both and no Shift gesture', () => {
  const keys = PULL_SHORTCUTS.entries.map((e) => e.keys);
  expect(keys).toContain('Alt + move sideways');
  expect(keys).toContain('Alt + move up / down');
  expect(keys.some((k) => /^Shift \+ move/.test(k))).toBe(false);
});

it('R9 R10 modifier moves and captured drags adjust without drawing, cancel restores the previous edit and dispose detaches', () => {
  const element = document.createElement('canvas');
  element.setPointerCapture = vi.fn();
  element.hasPointerCapture = () => false;
  const setOrbitFilter = vi.fn();
  const host = { element, scene: { orbitFilter: () => null, setOrbitFilter, onValuesChange: () => () => undefined,
    planePoint: () => null, paintSurface: () => ({ tilingX: 1, tilingY: 1 }) } };
  const plane = { surface: { pointAt: (e: PointerEvent) => ({x: e.clientX/100, y: .5}), liftAt: () => 0 },
    guides: {show: vi.fn()}, preview: vi.fn(), settle: vi.fn(), dispose: vi.fn() };
  let brush = { radius: 28, strength: 85, detail: 75 };
  const append = vi.fn();
  const binding = attachPullGestures(host as unknown as Parameters<typeof attachPullGestures>[0],
    plane as unknown as Parameters<typeof attachPullGestures>[1], () => ({
      brush, change: next => {brush = next;}, strokes: [], blocked: false, drag: vi.fn(), append, interrupt: vi.fn(),
    }));
  const send = (type: string, x: number, y: number, modifiers: Partial<PointerEventInit> = {}) =>
    element.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, ...modifiers }));
  send('pointermove', 10, 30, {shiftKey:true});
  send('pointermove', 30, 50, {shiftKey:true});
  expect(brush).toEqual({ radius: 28, strength: 85, detail: 75 }); // Shift has no brush gesture
  send('pointermove', 10, 30, {altKey:true});
  send('pointermove', 30, 31, {altKey:true});
  expect(brush).toEqual({ radius: 48, strength: 85, detail: 75 }); // sideways: radius only, the 1 px wobble is ignored
  send('pointerup', 30, 31);
  send('pointermove', 30, 50);
  send('pointerdown', 30, 50, {altKey:true});
  send('pointermove', 31, 30, {buttons:1,altKey:true});
  send('pointerup', 31, 30);
  expect(brush).toEqual({ radius: 48, strength: 95, detail: 75 }); // up: strength only, the 1 px drift is ignored
  expect(plane.preview).not.toHaveBeenCalled();
  send('pointerdown', 10, 50);
  send('pointermove', 30, 50, {buttons:1});
  send('pointercancel', 30, 50);
  expect(plane.settle).toHaveBeenCalledWith([]);
  expect(append).not.toHaveBeenCalled();
  send('pointerdown', 10, 50);
  send('pointerup', 30, 50);
  expect(append).toHaveBeenCalledOnce();
  binding.dispose();
  send('pointerdown', 20, 50);
  send('pointerup', 40, 50);
  expect(append).toHaveBeenCalledOnce();
  expect(setOrbitFilter).toHaveBeenLastCalledWith(null);
  expect(plane.dispose).toHaveBeenCalledOnce();
});

it('R12 a held stroke asks the pick to continue past the Plane edge; hover and the press do not', () => {
  const element = document.createElement('canvas');
  element.setPointerCapture = vi.fn();
  element.hasPointerCapture = () => false;
  const host = { element, scene: { orbitFilter: () => null, setOrbitFilter: vi.fn(), onValuesChange: () => () => undefined,
    planePoint: () => null, paintSurface: () => ({ tilingX: 1, tilingY: 1 }) } };
  const pointAt = vi.fn((e: PointerEvent) => ({ x: e.clientX / 100, y: .5 }));
  const plane = { surface: { pointAt, liftAt: () => 0 }, guides: { show: vi.fn() }, preview: vi.fn(), settle: vi.fn(), dispose: vi.fn() };
  attachPullGestures(host as unknown as Parameters<typeof attachPullGestures>[0],
    plane as unknown as Parameters<typeof attachPullGestures>[1], () => ({
      brush: { radius: 28, strength: 85, detail: 75 }, change: vi.fn(), strokes: [], blocked: false, drag: vi.fn(), append: vi.fn(), interrupt: vi.fn(),
    }));
  const send = (type: string, x: number, init: Partial<PointerEventInit> = {}) =>
    element.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: 50, ...init }));
  send('pointermove', 5);
  expect(pointAt).toHaveBeenLastCalledWith(expect.anything(), false);
  send('pointerdown', 5, { buttons: 1 });
  expect(pointAt).toHaveBeenLastCalledWith(expect.anything());
  send('pointermove', 120, { buttons: 1 });
  expect(pointAt).toHaveBeenLastCalledWith(expect.anything(), true);
  send('pointerup', 120);
  expect(pointAt).toHaveBeenLastCalledWith(expect.anything(), true);
});
