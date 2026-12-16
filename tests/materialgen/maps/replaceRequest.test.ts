import { describe, expect, it } from 'vitest';
import { needsConfirmation, openReplace, reconcileReplace, takeReplace, type ReplaceRequest } from '../../../src/materialgen/maps/replaceRequest';
import type { MapRecord, MapsState } from '../../../src/materialgen/maps';

const map = (key: string, extra: Partial<MapRecord> = {}): MapRecord => ({ originalKey: key, workingKey: key, undoKey: null, width: 1024, height: 1024, ...extra });
const state: MapsState = { size: 1024, maps: { albedo: map('a1', { workingKey: 'a2' }), normal: map('n1'), labels: map('l1', { derivedFrom: { kind: 'albedo', key: 'a2' } }) } };
const file = (name: string): File => new File(['x'], name, { type: 'image/png' });
const restore: ReplaceRequest = { action: 'restore' };
const calm = { opOpen: false, mapsOpen: true };

describe('materialgen/mask-notices R8 R9 needsConfirmation', () => {
  it('R8 a restore on the Color card with masks present asks; without masks, or on Roughness, Metal or Occlusion, it does not', () => {
    expect(needsConfirmation(state, 'albedo', restore)).toBe(true);
    expect(needsConfirmation({ size: 1024, maps: { albedo: map('a') } }, 'albedo', restore)).toBe(false);
    const more: MapsState = { size: 1024, maps: { ...state.maps, rough: map('r'), metal: map('m'), ao: map('o') } };
    for (const kind of ['rough', 'metal', 'ao'] as const) expect(needsConfirmation(more, kind, restore)).toBe(false);
  });

  it('R19 a restore on Normal or Height with masks present asks; a drop on them does not; without masks nothing asks', () => {
    const withHeight: MapsState = { size: 1024, maps: { ...state.maps, height: map('h1', { workingKey: 'h2' }) } };
    expect(needsConfirmation(withHeight, 'normal', restore)).toBe(true);
    expect(needsConfirmation(withHeight, 'height', restore)).toBe(true);
    expect(needsConfirmation(withHeight, 'height', { action: 'drop', files: [file('h.png')] })).toBe(false);
    expect(needsConfirmation({ size: 1024, maps: { normal: map('n'), height: map('h') } }, 'height', restore)).toBe(false);
  });

  it('R9 a drop asks only when at least one file is given; a cancelled picker (no files) does nothing', () => {
    expect(needsConfirmation(state, 'albedo', { action: 'drop', files: [file('a.png')] })).toBe(true);
    expect(needsConfirmation(state, 'albedo', { action: 'drop', files: [] })).toBe(false);
    expect(needsConfirmation(state, 'normal', { action: 'drop', files: [file('a.png')] })).toBe(false);
  });
});

describe('materialgen/mask-notices R11 latest wins', () => {
  it('R11 a restore then a drop holds the drop with its files, and the other way round', () => {
    const files = [file('new.png')];
    const first = openReplace(state, true, 'albedo', restore);
    const second = openReplace(state, true, 'albedo', { action: 'drop', files });
    expect(first.request).toEqual(restore);
    expect(second.request).toEqual({ action: 'drop', files });
    const third = openReplace(state, true, 'albedo', restore);
    expect(third.request).toEqual(restore);
  });
});

describe('materialgen/mask-notices R12 Yes runs once', () => {
  it('R12 taking the request returns it once and leaves nothing pending, so a second Yes runs nothing', () => {
    const pending = openReplace(state, true, 'albedo', restore);
    const first = takeReplace(pending, state, true);
    expect(first.run).toEqual({ kind: 'albedo', request: restore });
    expect(first.pending).toBeNull();
    expect(takeReplace(first.pending, state, true).run).toBeNull();
  });

  it('R12 nothing runs while the project is read-only', () => {
    const pending = openReplace(state, true, 'albedo', restore);
    expect(takeReplace(pending, state, false).run).toBeNull();
  });
});

describe('materialgen/mask-notices R13 the guard and the silent drops', () => {
  const pending = openReplace(state, true, 'albedo', restore);

  it('R13 an unchanged state keeps the request and lets Yes act', () => {
    expect(reconcileReplace(pending, state, true, calm)).toBe(pending);
    expect(takeReplace(pending, state, true).run).not.toBeNull();
  });

  it('R13 a changed Color working key, labels key, S or read-only flag stops Yes and drops the request', () => {
    const changed: MapsState[] = [
      { ...state, maps: { ...state.maps, albedo: map('a1', { workingKey: 'a3' }) } },
      { ...state, maps: { ...state.maps, labels: map('l2') } },
      { ...state, size: 2048 },
    ];
    for (const next of changed) {
      expect(takeReplace(pending, next, true).run).toBeNull();
      expect(reconcileReplace(pending, next, true, calm)).toBeNull();
    }
    expect(takeReplace(pending, state, false).run).toBeNull();
    expect(reconcileReplace(pending, state, false, calm)).toBeNull();
  });

  it('R13 masks going away, an op opening, or the Maps section collapsing drops the request', () => {
    const noMasks: MapsState = { ...state, maps: { albedo: state.maps.albedo!, normal: state.maps.normal! } };
    expect(reconcileReplace(pending, noMasks, true, calm)).toBeNull();
    expect(reconcileReplace(pending, state, true, { opOpen: true, mapsOpen: true })).toBeNull();
    expect(reconcileReplace(pending, state, true, { opOpen: false, mapsOpen: false })).toBeNull();
  });

  it('R13 an undo of the Color map drops the request, an undo of another map keeps it', () => {
    const colourUndone: MapsState = { ...state, maps: { ...state.maps, albedo: map('a1', { workingKey: 'a1' }) } };
    const normalUndone: MapsState = { ...state, maps: { ...state.maps, normal: map('n0') } };
    expect(reconcileReplace(pending, colourUndone, true, calm)).toBeNull();
    expect(reconcileReplace(pending, normalUndone, true, calm)).toBe(pending);
  });

  it('R13 no request stays null', () => {
    expect(reconcileReplace(null, state, true, calm)).toBeNull();
  });
});
