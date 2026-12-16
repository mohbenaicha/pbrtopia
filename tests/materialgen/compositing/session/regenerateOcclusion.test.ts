import { describe, expect, it } from 'vitest';
import type { MapsState } from '../../../../src/materialgen/maps';
import type { PixelImage } from '../../../../src/materialgen/maps/png/pngCodec';
import { aoRegenerationSource, renderRegeneratedOcclusion } from '../../../../src/materialgen/compositing/session/regenerateOcclusion';

const grey = (value: number): PixelImage => ({ width: 2, height: 2, channels: 1, data: new Uint8Array(4).fill(value) });
const record = (key: string) => ({ originalKey: key, workingKey: key, undoKey: null, width: 2, height: 2 });
const withAo = (from: 'height' | 'normal' | null, extra: Partial<MapsState['maps']> = {}): MapsState => ({
  size: 256,
  maps: { albedo: record('a'), height: record('h'), normal: record('n'), ao: from === null ? record('o') : { ...record('o'), derivedFrom: { kind: from, key: from === 'height' ? 'h' : 'n' } }, ...extra },
});

describe('aoRegenerationSource (compositing R79)', () => {
  it('R79 a computed occlusion is regenerated from the kind its derivation record names when the session painted that map', () => {
    expect(aoRegenerationSource(withAo('height'), { height: grey(1) })).toBe('height');
    expect(aoRegenerationSource(withAo('normal'), { normal: grey(1) })).toBe('normal');
  });

  it('R79 painting only the other source map, or none, leaves the occlusion alone', () => {
    expect(aoRegenerationSource(withAo('height'), { normal: grey(1) })).toBeNull();
    expect(aoRegenerationSource(withAo('normal'), { height: grey(1), colour: grey(1) })).toBeNull();
    expect(aoRegenerationSource(withAo('height'), {})).toBeNull();
  });

  it('R79 an occlusion with no derivation record (dropped) is never regenerated', () => {
    expect(aoRegenerationSource(withAo(null), { height: grey(1), normal: grey(1) })).toBeNull();
  });

  it('R79 an occlusion whose source map is gone, or no occlusion at all, is not regenerated', () => {
    const noHeight = withAo('height');
    delete noHeight.maps.height;
    expect(aoRegenerationSource(noHeight, { height: grey(1) })).toBeNull();
    const noAo = withAo('height');
    delete noAo.maps.ao;
    expect(aoRegenerationSource(noAo, { height: grey(1) })).toBeNull();
  });
});

describe('renderRegeneratedOcclusion (compositing R79)', () => {
  it('R79 renders the occlusion from the painted picture of the source map', async () => {
    const seen: Array<[string, PixelImage]> = [];
    const result = await renderRegeneratedOcclusion(withAo('height'), { height: grey(7) }, async (source, image) => { seen.push([source, image]); return grey(99); });
    expect(result).toEqual({ regenerated: { source: 'height', image: grey(99) }, failed: false });
    expect(seen).toHaveLength(1);
    expect(seen[0]![0]).toBe('height');
    expect(Array.from(seen[0]![1].data)).toEqual([7, 7, 7, 7]);
  });

  it('R79 renders nothing when there is nothing to regenerate', async () => {
    let calls = 0;
    const result = await renderRegeneratedOcclusion(withAo(null), { height: grey(7) }, async () => { calls += 1; return grey(1); });
    expect(result).toEqual({ regenerated: null, failed: false });
    expect(calls).toBe(0);
  });

  it('R79 a render that fails does not throw: Done keeps the painted maps and the occlusion stays stale', async () => {
    const result = await renderRegeneratedOcclusion(withAo('height'), { height: grey(7) }, async () => { throw new Error('graphics'); });
    expect(result).toEqual({ regenerated: null, failed: true });
  });
});
