import { hasMasks, isOutOfLineRestore, isReplaceAction } from './maskImpact';
import type { MapKind } from './mapKinds';
import type { MapsState } from './mapRecord';

/** Mask-notices R8, R9: the replacing action the user asked for and the confirm strip is holding back. */
export type ReplaceRequest = { action: 'restore' } | { action: 'drop'; files: readonly File[] };

/** Mask-notices R13: what the request was asked in. Yes acts only while all of it still holds. */
interface ReplaceSnapshot {
  colourKey: string | undefined; // the working key of the map the request is about (the Color map, or Normal or Height by R19)
  labelsKey: string | undefined;
  size: number | null; // S
  canWrite: boolean;
}

export interface PendingReplace {
  kind: MapKind;
  request: ReplaceRequest;
  snapshot: ReplaceSnapshot;
}

/** What the surroundings say besides the maps: an op open, or the Maps section collapsed (R13). */
export interface ReplaceEnvironment {
  opOpen: boolean;
  mapsOpen: boolean;
}

const snapshotOf = (state: MapsState, kind: MapKind, canWrite: boolean): ReplaceSnapshot => ({
  colourKey: state.maps[kind]?.workingKey,
  labelsKey: state.maps.labels?.workingKey,
  size: state.size,
  canWrite,
});

const sameSnapshot = (one: ReplaceSnapshot, other: ReplaceSnapshot): boolean =>
  one.colourKey === other.colourKey && one.labelsKey === other.labelsKey && one.size === other.size && one.canWrite === other.canWrite;

/**
 * Mask-notices R8, R9, R19: whether this action on this map must be confirmed first. A restore asks on the Color card and, out of line with the masks, on Normal
 * and Height; a drop asks on the Color card only. A drop with no file (a cancelled picker) does nothing and asks nothing.
 */
export function needsConfirmation(state: MapsState, kind: MapKind, request: ReplaceRequest): boolean {
  if (request.action === 'restore') return isReplaceAction(state, kind) || isOutOfLineRestore(state, kind);
  return isReplaceAction(state, kind) && request.files.length > 0;
}

/** Mask-notices R11: a new request is the pending one; any earlier request is gone (latest wins). */
export function openReplace(state: MapsState, canWrite: boolean, kind: MapKind, request: ReplaceRequest): PendingReplace {
  return { kind, request, snapshot: snapshotOf(state, kind, canWrite) };
}

/**
 * Mask-notices R12, R13: the answer Yes. The request is returned once, only when the state still matches the one it was asked in and the project is writable;
 * nothing stays pending either way, so a second Yes runs nothing.
 */
export function takeReplace(pending: PendingReplace | null, state: MapsState, canWrite: boolean): { pending: null; run: { kind: MapKind; request: ReplaceRequest } | null } {
  const valid = pending !== null && canWrite && sameSnapshot(pending.snapshot, snapshotOf(state, pending.kind, canWrite));
  return { pending: null, run: valid ? { kind: pending.kind, request: pending.request } : null };
}

/**
 * Mask-notices R13: the pending request after the world moved. It is dropped, silently, when the snapshot differs (a changed Color or labels map, S, read-only),
 * when the masks are gone, when an op is open or when the Maps section is collapsed; an unrelated change keeps the very same request.
 */
export function reconcileReplace(pending: PendingReplace | null, state: MapsState, canWrite: boolean, environment: ReplaceEnvironment): PendingReplace | null {
  if (pending === null) return null;
  if (!hasMasks(state) || environment.opOpen || !environment.mapsOpen) return null;
  return sameSnapshot(pending.snapshot, snapshotOf(state, pending.kind, canWrite)) ? pending : null;
}
