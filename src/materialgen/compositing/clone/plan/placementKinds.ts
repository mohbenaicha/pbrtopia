import type { JournalKind } from '../../gpu/createStampPainter';
import type { PaintedMap } from '../../session/strokeLog';

/** Which maps of the picture exist, as far as a placement is concerned. */
export interface MapPresence { height: boolean; normal: boolean }

/**
 * Clone R14, R15: the journaled targets a placement changes. Colour and roughness+metal always (the packed texture also holds the occlusion, R30); height only when
 * the map exists; a normal map brings the slope (cleared under the copy) and the override (the copied normal).
 */
export function placementKinds(present: MapPresence): JournalKind[] {
  const kinds: JournalKind[] = ['albedo', 'orm'];
  if (present.height) kinds.push('height');
  if (present.normal) kinds.push('slope', 'override');
  return kinds;
}

/** Clone R14, R30: the stored maps a placement changes, for the log Done reads: the packed texture is roughness and metal, and the occlusion when that map exists. */
export function placementMaps(kinds: readonly JournalKind[], present: { ao: boolean }): PaintedMap[] {
  const maps: PaintedMap[] = [];
  for (const kind of kinds) {
    if (kind === 'albedo') maps.push('albedo');
    else if (kind === 'orm') maps.push('rough', 'metal', ...(present.ao ? ['ao' as const] : []));
    else if (kind === 'height') maps.push('height');
    else if (!maps.includes('normal')) maps.push('normal');
  }
  return maps;
}
