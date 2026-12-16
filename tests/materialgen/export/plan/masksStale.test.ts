import { describe, expect, it } from 'vitest';
import { planExport, type ExportOptions } from '@mat/export';
import type { MapRecord, MapsState } from '@mat/maps';

const map = (key: string, extra: Partial<MapRecord> = {}): MapRecord => ({ originalKey: key, workingKey: key, undoKey: null, width: 1024, height: 1024, ...extra });
const withLabelsFrom = (key: string): MapsState => ({ size: 1024, maps: { albedo: map('a'), normal: map('n'), labels: map('l', { derivedFrom: { kind: 'albedo', key } }) } });
const options = (patch: Partial<ExportOptions> = {}): ExportOptions => ({ target: 'blender', packing: 'separate', includeHeight: true, includeAo: true, includeMasks: true, size: 1024, ...patch });
const input = (state: MapsState, hasMasks = true) => ({ projectName: 'Mossy bricks', colorMode: 'albedo' as const, state, hasMasks });

describe('materialgen/mask-notices R15 planExport masksStale', () => {
  it('R15 is true when the labels are exported and were made from an earlier albedo', () => {
    expect(planExport(input(withLabelsFrom('a-before')), options()).masksStale).toBe(true);
  });

  it('R15 is also true when the Color map has been cleared since the masks were made', () => {
    const cleared = withLabelsFrom('a');
    delete cleared.maps.albedo;
    expect(planExport(input(cleared), options()).masksStale).toBe(true);
  });

  it('R15 is false when the masks match the albedo', () => {
    expect(planExport(input(withLabelsFrom('a')), options()).masksStale).toBe(false);
  });

  it('R15 is false when the labels are not exported: the option is off, or there is no masks record', () => {
    expect(planExport(input(withLabelsFrom('a-before')), options({ includeMasks: false })).masksStale).toBe(false);
    expect(planExport(input(withLabelsFrom('a-before'), false), options()).masksStale).toBe(false);
  });

  it('R15 leaves `stale`, the derived picture maps of export R27, as it was', () => {
    const state = withLabelsFrom('a-before');
    state.maps.ao = map('o', { derivedFrom: { kind: 'height', key: 'h-before' } });
    state.maps.height = map('h');
    const plan = planExport(input(state), options());
    expect(plan.stale).toEqual(['ao']);
    expect(plan.masksStale).toBe(true);
  });
});
