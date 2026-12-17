import { describe, expect, it } from 'vitest';
import { hasMasks, isOutOfLineRestore, isReplaceAction } from '../../../src/materialgen/maps/maskImpact';
import { isStale, restoreOriginal } from '../../../src/materialgen/maps/mapOperations';
import type { MapRecord, MapsState } from '../../../src/materialgen/maps';

const map = (key: string, extra: Partial<MapRecord> = {}): MapRecord => ({ originalKey: key, workingKey: key, undoKey: null, width: 1024, height: 1024, ...extra });
const withLabels = (colour: 'albedo' | 'diffuse', labelsFrom: string): MapsState => ({
  size: 1024,
  maps: { [colour]: map(`${colour}1`, { workingKey: `${colour}2` }), normal: map('n'), labels: map('l', { derivedFrom: { kind: colour, key: labelsFrom } }) },
});

describe('materialgen/mask-notices R3 hasMasks', () => {
  it('R3 is true when the project has a labels map and false without one', () => {
    expect(hasMasks(withLabels('albedo', 'albedo2'))).toBe(true);
    expect(hasMasks({ size: 1024, maps: { albedo: map('a') } })).toBe(false);
    expect(hasMasks({ size: null, maps: {} })).toBe(false);
  });
});

describe('materialgen/mask-notices R4 isReplaceAction', () => {
  it('R4 holds for the Color card, albedo or diffuse, whenever masks are present, fresh or stale after a filter', () => {
    expect(isReplaceAction(withLabels('albedo', 'albedo2'), 'albedo')).toBe(true); // fresh
    expect(isReplaceAction(withLabels('albedo', 'albedo-before-the-filter'), 'albedo')).toBe(true); // stale by key, yet still aligned (a filter moves nothing)
    expect(isReplaceAction(withLabels('diffuse', 'diffuse2'), 'diffuse')).toBe(true); // labels derived from diffuse
    expect(isReplaceAction(withLabels('diffuse', 'old'), 'diffuse')).toBe(true);
  });

  it('R4 does not hold without masks, on an empty Color card, or on any other map', () => {
    expect(isReplaceAction({ size: 1024, maps: { albedo: map('a') } }, 'albedo')).toBe(false);
    const noColour: MapsState = { size: 1024, maps: { normal: map('n'), labels: map('l') } };
    expect(isReplaceAction(noColour, 'albedo')).toBe(false); // an empty slot is a place, not an edit (maps R36)
    for (const kind of ['normal', 'height', 'rough', 'metal', 'ao', 'labels'] as const) expect(isReplaceAction(withLabels('albedo', 'albedo2'), kind)).toBe(false);
  });
});

describe('materialgen/mask-notices R14 what Yes changes', () => {
  it('R14 Restore original replaces only the albedo; labels, rough and metal are untouched and the labels read as stale by the existing rule', () => {
    const before: MapsState = { size: 1024, maps: { albedo: map('a1', { workingKey: 'a2', undoKey: 'a1' }), rough: map('r'), metal: map('m'), labels: map('l', { derivedFrom: { kind: 'albedo', key: 'a2' } }) } };
    expect(isStale(before, 'labels')).toBe(false);
    const after = restoreOriginal(before, 'albedo');
    expect(after.maps.albedo?.workingKey).toBe('a1');
    expect(after.maps.labels).toEqual(before.maps.labels);
    expect(after.maps.rough).toEqual(before.maps.rough);
    expect(after.maps.metal).toEqual(before.maps.metal);
    expect(isStale(after, 'labels')).toBe(true);
  });
});

describe('materialgen/mask-notices R19 isOutOfLineRestore', () => {
  const masked = (): MapsState => ({ size: 1024, maps: { ...withLabels('albedo', 'albedo2').maps, height: map('h1', { workingKey: 'h2' }), rough: map('r'), metal: map('m'), ao: map('o') } });

  it('R19 holds for an existing Normal or Height map when masks are present', () => {
    expect(isOutOfLineRestore(masked(), 'normal')).toBe(true);
    expect(isOutOfLineRestore(masked(), 'height')).toBe(true);
  });

  it('R19 does not hold without masks, for an empty card, or for the Color, Roughness, Metal and Occlusion cards', () => {
    expect(isOutOfLineRestore({ size: 1024, maps: { normal: map('n'), height: map('h') } }, 'normal')).toBe(false); // no masks
    expect(isOutOfLineRestore(withLabels('albedo', 'albedo2'), 'height')).toBe(false); // no height map yet
    for (const kind of ['albedo', 'diffuse', 'rough', 'metal', 'ao', 'labels'] as const) expect(isOutOfLineRestore(masked(), kind)).toBe(false);
  });
});
