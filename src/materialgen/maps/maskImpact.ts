import { slotOfKind, type MapKind } from './mapKinds';
import type { MapsState } from './mapRecord';

/**
 * Mask-notices R3: whether the project has material masks (a labels map). Every notice keys on this, not on freshness: a filter gives the albedo a new
 * working key, so the labels read as stale (maps R32) while they still lie on the same pixels.
 */
export function hasMasks(state: MapsState): boolean {
  return state.maps.labels !== undefined;
}

/**
 * Mask-notices R4: whether replacing this map outright would leave the masks behind: the Color slot (albedo or diffuse), the map exists (a drop on an
 * empty slot is a place, maps R36), and masks are present.
 */
export function isReplaceAction(state: MapsState, kind: MapKind): boolean {
  return slotOfKind(kind) === 'color' && state.maps[kind] !== undefined && hasMasks(state);
}

/**
 * Mask-notices R19: whether restoring this map's original would put an uncropped, unmirrored picture back under an edited albedo and masks: an existing
 * Normal or Height map while masks are present. (Crop, mirror, seam and swap edit every map, so the original no longer lies on the edited albedo.)
 */
export function isOutOfLineRestore(state: MapsState, kind: MapKind): boolean {
  const slot = slotOfKind(kind);
  return (slot === 'normal' || slot === 'height') && state.maps[kind] !== undefined && hasMasks(state);
}
