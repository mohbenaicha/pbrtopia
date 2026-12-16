import { describe, expect, it } from 'vitest';
import type { MapsState } from '../../../../src/materialgen/maps';
import { occlusionNoteFor } from '../../../../src/materialgen/compositing/ui/occlusionNote';

const record = (key: string) => ({ originalKey: key, workingKey: key, undoKey: null, width: 2, height: 2 });
const computed = (from: 'height' | 'normal'): MapsState => ({
  size: 256, maps: { albedo: record('a'), height: record('h'), normal: record('n'), ao: { ...record('o'), derivedFrom: { kind: from, key: 'x' } } },
});
const dropped: MapsState = { size: 256, maps: { albedo: record('a'), height: record('h'), ao: record('o') } };
const none: MapsState = { size: 256, maps: { albedo: record('a'), height: record('h') } };

describe('occlusionNoteFor (clone R28, compositing R79)', () => {
  it('R79 a computed occlusion says it is regenerated from its source on Done, in both tools', () => {
    for (const tool of ['stamp', 'clone'] as const) {
      expect(occlusionNoteFor(computed('height'), tool)).toBe('Occlusion is regenerated from height when you press Done, if it was painted.');
      expect(occlusionNoteFor(computed('normal'), tool)).toBe('Occlusion is regenerated from normal when you press Done, if it was painted.');
    }
  });

  it('R79 an occlusion that is not computed is not applied by Stamp and copied, without a note, by Clone', () => {
    expect(occlusionNoteFor(dropped, 'stamp')).toBe('Does not apply to the occlusion map.');
    expect(occlusionNoteFor(dropped, 'clone')).toBeNull();
  });

  it('R28 a material without an occlusion map gets no note', () => {
    expect(occlusionNoteFor(none, 'stamp')).toBeNull();
    expect(occlusionNoteFor(none, 'clone')).toBeNull();
  });

  it('R79 a computed occlusion whose source map is gone is not regenerated, so it is told like one that is not computed', () => {
    const state = computed('height');
    delete state.maps.height;
    expect(occlusionNoteFor(state, 'stamp')).toBe('Does not apply to the occlusion map.');
    expect(occlusionNoteFor(state, 'clone')).toBeNull();
  });
});
