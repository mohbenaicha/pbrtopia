import type { MapsState, PixelImage } from '@mat/maps';
import type { PaintedPictures } from './commitPaint';

/** The map a computed occlusion can be made from (maps R32). */
export type OcclusionSource = 'height' | 'normal';

/** Compositing R79: the occlusion rendered again from a painted picture, ready for the commit. */
export interface RegeneratedOcclusion { source: OcclusionSource; image: PixelImage }

/** Renders the occlusion of `source` from `image` with the project's remembered settings (the app's Regenerate does the same); may throw (graphics error). */
export type RenderOcclusion = (source: OcclusionSource, image: PixelImage) => Promise<PixelImage>;

/**
 * Compositing R79: which map Done regenerates the occlusion from, or null. Only a computed occlusion (its derivation record names height or normal) whose source map
 * still exists, and only when this session painted that map; a dropped occlusion (no record) is never touched.
 */
export function aoRegenerationSource(state: MapsState, pictures: PaintedPictures): OcclusionSource | null {
  const source = state.maps.ao?.derivedFrom?.kind;
  if (source !== 'height' && source !== 'normal') return null;
  if (state.maps[source] === undefined || pictures[source] === undefined) return null;
  return source;
}

/**
 * Compositing R79: renders the occlusion for Done. A render that fails does not stop Done: `failed` is set and the occlusion stays as it was (stale, maps R32).
 * O(render), on the GPU; nothing when there is nothing to regenerate.
 */
export async function renderRegeneratedOcclusion(state: MapsState, pictures: PaintedPictures, render: RenderOcclusion): Promise<{ regenerated: RegeneratedOcclusion | null; failed: boolean }> {
  const source = aoRegenerationSource(state, pictures);
  if (source === null) return { regenerated: null, failed: false };
  try {
    return { regenerated: { source, image: await render(source, pictures[source]!) }, failed: false };
  } catch {
    return { regenerated: null, failed: true };
  }
}
