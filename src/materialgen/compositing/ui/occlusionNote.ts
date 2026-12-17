import type { MapsState } from '@mat/maps';
import type { PaintTool } from './paintTool';

/** Compositing R79, clone R28: the panel's line about the occlusion map, or null when there is nothing to say. */
export function occlusionNoteFor(state: MapsState, tool: PaintTool): string | null {
  const ao = state.maps.ao;
  if (ao === undefined) return null;
  const source = ao.derivedFrom?.kind;
  if ((source === 'height' || source === 'normal') && state.maps[source] !== undefined) return `Occlusion is regenerated from ${source} when you press Done, if it was painted.`;
  return tool === 'stamp' ? 'Does not apply to the occlusion map.' : null;
}
