import type { GenerationPlan } from './planTypes';

/**
 * Mask-notices R17: whether the Generate section advises generating Metal-Roughness separately: the plan holds that card together with at least one map.
 * Metal-Roughness alone (Single map) is already what the tip advises, and a plan without it has nothing to advise.
 */
export function shouldTipSeparateMasks(plan: GenerationPlan): boolean {
  return plan.decomposition !== null && plan.images.some((image) => image.maps.length > 0);
}
