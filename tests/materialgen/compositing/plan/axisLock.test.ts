import { describe, expect, it } from 'vitest';
import { advanceAxisLock, beginAxisLock, createAltAxisAnchor, LOCK_PX } from '@mat/compositing/plan/axisLock';
import { STRENGTH_PER_PIXEL, strengthByPointer } from '@mat/compositing/plan/strengthByPointer';

const run = (points: Array<[number, number]>) => {
  let lock = beginAxisLock({ x: 0, y: 0 });
  const steps = points.map(([x, y]) => {
    const step = advanceAxisLock(lock, { x, y });
    lock = step.lock;
    return { axis: step.axis, delta: step.delta };
  });
  return steps;
};

describe('materialgen axis lock (push / pull R10, clone R31)', () => {
  it('TestR10_nothing_is_read_until_the_net_movement_passes_the_lock_distance', () => {
    const steps = run([[LOCK_PX - 1, 0]]);
    expect(steps[0]).toEqual({ axis: null, delta: 0 });
  });

  it('TestR10_a_sideways_start_reads_x_and_ignores_the_crossing_vertical_wobble', () => {
    const steps = run([[10, 1], [20, 3], [30, 0]]);
    expect(steps[0]).toEqual({ axis: 'x', delta: 10 });
    expect(steps[1]).toEqual({ axis: 'x', delta: 10 });
    expect(steps[2]).toEqual({ axis: 'x', delta: 10 });
  });

  it('TestR10_an_upward_start_reads_y_with_up_positive', () => {
    const steps = run([[1, -10], [0, -20]]);
    expect(steps[0]).toEqual({ axis: 'y', delta: 10 });
    expect(steps[1]).toEqual({ axis: 'y', delta: 10 });
  });

  it('TestR10_a_tie_goes_to_x', () => {
    expect(run([[10, 10]])[0]?.axis).toBe('x');
  });

  it('TestR10_the_direction_switches_only_when_the_other_side_is_twice_the_current_one', () => {
    // Locked on x, then a stretch of 8+ px that is mostly vertical.
    const steps = run([[10, 0], [10, -9]]);
    expect(steps[1]?.axis).toBe('y');
    expect(steps[1]?.delta).toBe(9);
    // A stretch only slightly more vertical than sideways stays on x.
    const stays = run([[10, 0], [15, -6]]);
    expect(stays[1]?.axis).toBe('x');
  });

  it('TestR10_a_point_that_is_not_finite_changes_nothing', () => {
    const lock = beginAxisLock({ x: 0, y: 0 });
    const step = advanceAxisLock(lock, { x: Number.NaN, y: 0 });
    expect(step.lock).toBe(lock);
    expect(step.axis).toBeNull();
  });

  it('TestR31_the_alt_anchor_needs_Alt_alone_with_no_button_and_reads_one_axis_at_a_time', () => {
    const anchor = createAltAxisAnchor();
    const alt = (clientX: number, clientY: number, extra: Partial<{ shiftKey: boolean; ctrlKey: boolean; buttons: number }> = {}) =>
      ({ altKey: true, ctrlKey: false, shiftKey: false, buttons: 0, clientX, clientY, ...extra });
    expect(anchor.move(alt(0, 0), false)).toBeNull(); // the first movement only sets the anchor
    expect(anchor.move(alt(20, 2), false)).toEqual({ axis: 'x', delta: 20 });
    expect(anchor.move(alt(20, 30, { shiftKey: true }), false)).toBeNull();
    expect(anchor.move(alt(0, 0), true)).toBeNull(); // drawing: no gesture
    expect(anchor.move(alt(0, 0), false)).toBeNull(); // anchors again after the break
    expect(anchor.move(alt(1, -20), false)).toEqual({ axis: 'y', delta: 20 });
  });

  it('TestR31_reset_makes_the_next_movement_an_anchor_again', () => {
    const anchor = createAltAxisAnchor();
    const alt = (clientX: number, clientY: number) => ({ altKey: true, ctrlKey: false, shiftKey: false, buttons: 0, clientX, clientY });
    anchor.move(alt(0, 0), false);
    anchor.reset();
    expect(anchor.move(alt(50, 0), false)).toBeNull();
  });
});

describe('clone R31: strength by pointer', () => {
  it('TestR31_half_a_percentage_point_per_pixel_up_increases_and_down_decreases', () => {
    expect(STRENGTH_PER_PIXEL).toBe(0.005);
    expect(strengthByPointer(0.5, 20)).toBeCloseTo(0.6, 10);
    expect(strengthByPointer(0.5, -20)).toBeCloseTo(0.4, 10);
  });

  it('TestR31_strength_stays_between_0_and_1', () => {
    expect(strengthByPointer(0.95, 100)).toBe(1);
    expect(strengthByPointer(0.05, -100)).toBe(0);
  });

  it('TestR31_a_movement_that_is_not_finite_keeps_the_strength', () => {
    expect(strengthByPointer(0.7, Number.NaN)).toBe(0.7);
  });
});
