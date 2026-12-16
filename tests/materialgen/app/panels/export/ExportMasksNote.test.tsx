// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IconButton } from '@shared/ui-kit';
import { DEFAULT_PREVIEW_VALUES } from '@mat/storage';
import type { MapRecord, MapsState } from '@mat/maps';
import { ExportSection } from '@mat/app/panels/export/ExportSection';
import { useExportDialog } from '@mat/app/panels/export/useExportDialog';

afterEach(cleanup);

const record = (key: string, extra: Partial<MapRecord> = {}): MapRecord => ({ originalKey: key, workingKey: key, undoKey: null, width: 8, height: 8, ...extra });
const row = (label: number, name: string) => ({ label, name, description: '', location: '', defaultMaterial: 'Brick', top3: ['Brick'], matchKind: 'keyword', material: 'Brick', rough: 0.8, metal: 0, height: 0 });
const masks = { source: 'model', feather: 0, palette: [{ label: 0, hex: '#FF0000', name: 'red' }], rows: [row(0, 'Wall')] };
const NOTE_START = 'changed or was removed after the material masks were made';

const stateWith = (labelsFrom: string, colour: 'albedo' | 'diffuse' = 'albedo'): MapsState =>
  ({ size: 8 as never, maps: { [colour]: record('a'), labels: record('l', { derivedFrom: { kind: colour, key: labelsFrom } }) } }) as MapsState;

function Harness({ state, colorMode }: { state: MapsState; colorMode: 'albedo' | 'diffuse' }): React.JSX.Element {
  const dialog = useExportDialog({ projectName: 'Mossy bricks', colorMode, state, preview: DEFAULT_PREVIEW_VALUES, masksRecord: masks as never, readBlob: async () => null });
  return (
    <>
      <IconButton label="Export material" icon={null} onClick={dialog.show} />
      <ExportSection dialog={dialog} />
    </>
  );
}
function open(state: MapsState, colorMode: 'albedo' | 'diffuse' = 'albedo', includeMasks = true) {
  render(<Harness state={state} colorMode={colorMode} />);
  fireEvent.click(screen.getByRole('button', { name: 'Export material' }));
  const dialog = within(screen.getByRole('dialog'));
  const toggle = dialog.getByRole('switch', { name: 'Include material masks' }) as HTMLInputElement;
  if (includeMasks !== toggle.checked) fireEvent.click(toggle);
  return dialog;
}

describe('materialgen/mask-notices R16 the export dialog note', () => {
  it('R16 with the masks included and out of date, a note with the exact words shows above the file list; Export stays enabled', () => {
    const dialog = open(stateWith('a-before'));
    const note = dialog.getByText(new RegExp(NOTE_START));
    expect(note.textContent).toBe('The albedo changed or was removed after the material masks were made. If it was cropped, mirrored or cloned, the masks no longer line up. They are exported as they are.');
    const files = dialog.getByRole('list', { name: 'Files' });
    expect(note.compareDocumentPosition(files) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // above the list
    expect((dialog.getByRole('button', { name: 'Export' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('R16 names the colour word of the colour mode', () => {
    const dialog = open(stateWith('a-before', 'diffuse'), 'diffuse');
    expect(dialog.getByText(new RegExp(NOTE_START)).textContent).toMatch(/^The diffuse changed/);
  });

  it('R16 no note when the masks match the albedo, or when the masks are not included', () => {
    expect(open(stateWith('a')).queryByText(new RegExp(NOTE_START))).toBeNull();
    cleanup();
    expect(open(stateWith('a-before'), 'albedo', false).queryByText(new RegExp(NOTE_START))).toBeNull();
  });
});
