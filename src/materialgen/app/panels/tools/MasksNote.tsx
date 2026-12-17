import { HazardStrip } from '@shared/ui-kit';
import { hasMasks, type MapsState } from '@mat/maps';

/** Mask-notices R5: the words under every map tool that moves or paints pixels. */
export const MASKS_NOTE_TEXT = 'NOTE: material masks will not be updated';

/** Mask-notices R7: the sentence a one-click tool (Swap diagonals) adds to its tooltip. */
export const MASKS_HINT_SENTENCE = 'Material masks will not be updated.';

/** Mask-notices R5: the note a tool panel shows under its action row, or nothing when the project has no masks. */
export function masksNoteFor(state: MapsState): React.JSX.Element | null {
  return hasMasks(state) ? <HazardStrip tone="note">{MASKS_NOTE_TEXT}</HazardStrip> : null;
}
