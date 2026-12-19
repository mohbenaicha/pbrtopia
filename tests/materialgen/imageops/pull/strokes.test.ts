import { expect, it } from 'vitest';
import { computeStroke, appendStroke, type PullHistory } from '@mat/imageops/pull/strokes';

const start = { x: 0.2, y: 0.3, radius: 0.01, strength: 50, detail: 75 };
it('R3 ignores clicks, scales travel and caps long pulls at 24 radii', () => {
  expect(computeStroke(start, .2, .3)).toBeNull();
  const stroke = computeStroke(start, .4, .3)!;
  expect(stroke.dx).toBeCloseTo(.1);
  expect(stroke.x).toBeCloseTo(.3);
  expect(stroke.detail).toBe(.75);
  expect(computeStroke(start, .2, 2)!.dy).toBeCloseTo(.24);
});
it('R6 branches from undo, snapshots settings and stops at 64', () => {
  const a = computeStroke(start, .4, .3)!;
  const b = computeStroke({...start, detail: 0}, .5, .6)!;
  let h: PullHistory = { strokes: [a,a], position: 1 };
  h = appendStroke(h,b);
  expect(h.strokes).toEqual([a,b]);
  for(let i=0;i<70;i++) h=appendStroke(h,a);
  expect(h.position).toBe(64);
  expect(h.strokes).toHaveLength(64);
});
