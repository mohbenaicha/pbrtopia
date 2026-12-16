import { describe, expect, it } from 'vitest';
import { shouldTipSeparateMasks } from '@mat/generation/plan/maskTip';
import type { GenerationPlan, SheetSettings } from '@mat/generation/plan/planTypes';

const gemini: SheetSettings = { provider: 'gemini', modelId: 'gemini-nano-banana-2.1', resolutionKey: '1K', quality: 'minimal' };

describe('materialgen/mask-notices R17 shouldTipSeparateMasks', () => {
  it('R17 is true when Metal-Roughness is planned together with at least one map', () => {
    expect(shouldTipSeparateMasks({ images: [{ maps: ['albedo', 'height'], settings: gemini }], decomposition: gemini })).toBe(true);
    expect(shouldTipSeparateMasks({ images: [{ maps: [], settings: gemini }, { maps: ['height'], settings: gemini }], decomposition: gemini })).toBe(true);
  });

  it('R17 is false for Metal-Roughness alone (Single map), for maps alone, for an image with no map, and for an empty plan', () => {
    const plans: GenerationPlan[] = [
      { images: [], decomposition: gemini },
      { images: [{ maps: ['albedo'], settings: gemini }], decomposition: null },
      { images: [{ maps: [], settings: gemini }], decomposition: gemini },
      { images: [], decomposition: null },
    ];
    for (const plan of plans) expect(shouldTipSeparateMasks(plan)).toBe(false);
  });
});
