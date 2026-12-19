// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MapsController, MapsState } from '@mat/maps';
import { MapCards } from '@mat/app/panels/MapCards';
import { encodePng, type PixelImage } from '../../../../src/materialgen/maps/png/pngCodec';

vi.mock('@mat/imageops/ui/pixelPictureUrl', () => ({ pixelsToPictureUrl: vi.fn(async () => 'blob:preview') }));

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => 'blob:picture');
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

const NOTE = 'NOTE: material masks will not be updated';
const picture: PixelImage = { width: 2, height: 2, channels: 3, data: new Uint8Array(12).fill(50) };
const readBlob = async (): Promise<Blob | null> => new Blob([encodePng(picture) as BlobPart], { type: 'image/png' });
const record = (key: string, extra: Record<string, unknown> = {}) => ({ originalKey: key, workingKey: key, undoKey: null, width: 2, height: 2, ...extra });
/** An edited albedo (working a2, original a1), a normal map, and labels made from the edited albedo. */
const masked = (colour: 'albedo' | 'diffuse' = 'albedo') =>
  ({ size: 2048, maps: { [colour]: record(`${colour}1`, { workingKey: `${colour}2`, undoKey: `${colour}1` }), normal: record('n1'), labels: record('l1', { derivedFrom: { kind: colour, key: `${colour}2` } }) } }) as unknown as MapsState;
const unmasked = { size: 2048, maps: { albedo: record('albedo1', { workingKey: 'albedo2', undoKey: 'albedo1' }), normal: record('n1') } } as unknown as MapsState;

function show(state: MapsState, extra: { colorMode?: 'albedo' | 'diffuse'; canWrite?: boolean; busy?: string[] } = {}) {
  const controller = {
    busy: new Set(extra.busy ?? []),
    message: null,
    dismissMessage: vi.fn(),
    refuse: vi.fn(),
    dropFiles: vi.fn(),
    undo: vi.fn(),
    applyEdits: vi.fn(async () => true),
    restoreOriginal: vi.fn(),
    clear: vi.fn(),
    changeSize: vi.fn(),
    download: vi.fn(),
  } as unknown as MapsController;
  const sessions = { openPull: vi.fn(), openFilter: vi.fn(), openAo: vi.fn(), openNormal: vi.fn(), geometry: { crop: vi.fn(), mirror: vi.fn(), swap: vi.fn(), seam: vi.fn() } };
  const props = { colorMode: extra.colorMode ?? 'albedo', canWrite: extra.canWrite ?? true, controller, readBlob, sessions, aoParams: undefined, onAoParamsChange: vi.fn(), normalParams: undefined, onNormalParamsChange: vi.fn(), onToolViewChange: vi.fn(), tiling: { x: 1, y: 1 }, onTilingChange: vi.fn() };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const view = render(<MapCards state={state} {...(props as any)} />);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rerender = (next: MapsState, patch: Record<string, unknown> = {}): void => view.rerender(<MapCards state={next} {...({ ...props, ...patch } as any)} />);
  return { controller, rerender };
}
const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name }) as HTMLButtonElement;
const colourCard = (name = 'Albedo'): HTMLElement => screen.getByRole('region', { name });
const dropOn = (card: HTMLElement, files: File[]): void => {
  const zone = card.querySelector('.map-half__drop') as HTMLElement;
  fireEvent.drop(zone, { dataTransfer: { files, types: ['Files'], dropEffect: 'copy' } });
};
const png = (name = 'new.png'): File => new File(['x'], name, { type: 'image/png' });
const strip = (): HTMLElement | null => screen.queryByRole('group', { name: /anyway\?/ });

describe('materialgen/mask-notices R5 R6 the note under the map tools', () => {
  for (const tool of ['Crop', 'Mirror', 'Blend edges']) {
    it(`R5 ${tool} shows the exact note under its action row when masks are present, and none without`, () => {
      show(masked());
      fireEvent.click(button(tool));
      const panel = screen.getByRole('region', { name: tool });
      const note = within(panel).getByText(NOTE);
      const actions = panel.querySelector('.tool-panel__actions') as HTMLElement;
      expect(actions.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // under the row
      expect(within(panel).queryAllByRole('button', { name: /dismiss|close/i })).toHaveLength(0); // R6: cannot be dismissed
      expect(within(panel).getByRole('button', { name: 'Cancel' }).hasAttribute('disabled')).toBe(false); // R6: disables nothing
      cleanup();
      show(unmasked);
      fireEvent.click(button(tool));
      expect(screen.queryByText(NOTE)).toBeNull();
    });
  }

  it('R5 the note shows when the masks are stale by key too (the words stay true)', () => {
    const stale = masked();
    (stale.maps.labels as unknown as { derivedFrom: unknown }).derivedFrom = { kind: 'albedo', key: 'albedo-before' };
    show(stale);
    fireEvent.click(button('Crop'));
    expect(screen.getByText(NOTE)).toBeTruthy();
  });
});

describe('materialgen/mask-notices R7 Swap diagonals tooltip', () => {
  const hintOf = (): string => {
    fireEvent.keyDown(document, { key: 'Tab' }); // keyboard focus opens a tooltip at once
    act(() => button('Swap diagonals').focus());
    return screen.getByRole('tooltip').textContent ?? '';
  };

  it('R7 gains the sentence when masks are present and not without', () => {
    show(masked());
    expect(hintOf()).toContain('Material masks will not be updated.');
    cleanup();
    show(unmasked);
    expect(hintOf()).not.toContain('Material masks');
  });
});

describe('materialgen/mask-notices R8 Restore original asks first', () => {
  it('R8 with masks present Restore does not run; the strip asks with the colour word; Yes runs it once', () => {
    const { controller } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    expect(controller.restoreOriginal).not.toHaveBeenCalled();
    const asking = screen.getByRole('group', { name: 'Restoring the original albedo leaves the material masks out of date. Restore anyway?' });
    expect(asking).toBeTruthy();
    fireEvent.click(within(asking).getByRole('button', { name: 'Yes' }));
    expect(controller.restoreOriginal).toHaveBeenCalledTimes(1);
    expect(controller.restoreOriginal).toHaveBeenCalledWith('albedo');
    expect(strip()).toBeNull();
  });

  it('R8 No runs nothing and takes the strip away', () => {
    const { controller } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    fireEvent.click(within(strip()!).getByRole('button', { name: 'No' }));
    expect(controller.restoreOriginal).not.toHaveBeenCalled();
    expect(strip()).toBeNull();
  });

  it('R8 uses the colour word of the colour mode', () => {
    show(masked('diffuse'), { colorMode: 'diffuse' });
    fireEvent.click(button('Restore original Diffuse'));
    expect(strip()?.textContent).toContain('Restoring the original diffuse');
  });

  it('R8 without masks, or on Roughness, Metal or Occlusion, Restore runs at once', () => {
    const none = show(unmasked);
    fireEvent.click(button('Restore original Albedo'));
    expect(none.controller.restoreOriginal).toHaveBeenCalledWith('albedo');
    expect(strip()).toBeNull();
    cleanup();
    const other = show(maskedWith({ rough: record('r1', { workingKey: 'r2', undoKey: 'r1' }) }));
    fireEvent.click(button('Restore original Roughness'));
    expect(other.controller.restoreOriginal).toHaveBeenCalledWith('rough');
    expect(strip()).toBeNull();
  });
});

/** masked() with more maps; every edited map has a working key unlike its original so Restore is enabled. */
function maskedWith(extra: Record<string, unknown>): MapsState {
  const state = masked();
  Object.assign(state.maps, { normal: record('n1', { workingKey: 'n2', undoKey: 'n1' }) }, extra);
  return state;
}

describe('materialgen/mask-notices R19 Restore original on Normal and Height asks first', () => {
  const edited = (): MapsState => maskedWith({ height: record('h1', { workingKey: 'h2', undoKey: 'h1' }) });

  it('R19 R10 Restore Normal asks with its own wording, the strip directly under the first row; Yes restores once', () => {
    const { controller } = show(edited());
    fireEvent.click(button('Restore original Normal'));
    expect(controller.restoreOriginal).not.toHaveBeenCalled();
    const asking = screen.getByRole('group', { name: 'Restoring the original normal may leave it out of line with the albedo and the material masks. Restore anyway?' });
    expect(asking.parentElement!.previousElementSibling).toBe(screen.getByRole('region', { name: 'Normal' }));
    fireEvent.click(within(asking).getByRole('button', { name: 'Yes' }));
    expect(controller.restoreOriginal).toHaveBeenCalledTimes(1);
    expect(controller.restoreOriginal).toHaveBeenCalledWith('normal');
    expect(strip()).toBeNull();
  });

  it('R19 R10 Restore Height asks with its own wording, the strip under Height\'s row; No does nothing', () => {
    const { controller } = show(edited());
    fireEvent.click(button('Restore original Height'));
    const asking = screen.getByRole('group', { name: 'Restoring the original height may leave it out of line with the albedo and the material masks. Restore anyway?' });
    expect(asking.parentElement!.previousElementSibling).toBe(screen.getByRole('region', { name: 'Height' }));
    fireEvent.click(within(asking).getByRole('button', { name: 'No' }));
    expect(controller.restoreOriginal).not.toHaveBeenCalled();
    expect(strip()).toBeNull();
  });

  it('R19 the wording names the diffuse map in diffuse mode', () => {
    const state = masked('diffuse');
    Object.assign(state.maps, { normal: record('n1', { workingKey: 'n2', undoKey: 'n1' }) });
    show(state, { colorMode: 'diffuse' });
    fireEvent.click(button('Restore original Normal'));
    expect(screen.getByRole('group', { name: 'Restoring the original normal may leave it out of line with the diffuse and the material masks. Restore anyway?' })).toBeTruthy();
  });

  it('R11 R19 asking about Height after Normal replaces the strip: one strip, and Yes restores Height only', () => {
    const { controller } = show(edited());
    fireEvent.click(button('Restore original Normal'));
    fireEvent.click(button('Restore original Height'));
    expect(screen.getAllByRole('group', { name: /anyway\?/ })).toHaveLength(1);
    fireEvent.click(within(strip()!).getByRole('button', { name: 'Yes' }));
    expect(controller.restoreOriginal).toHaveBeenCalledTimes(1);
    expect(controller.restoreOriginal).toHaveBeenCalledWith('height');
  });

  it('R19 without masks Restore Normal and Height run at once, and a drop on Normal is not asked about', () => {
    const none: MapsState = { size: 2048, maps: { albedo: record('a1'), normal: record('n1', { workingKey: 'n2', undoKey: 'n1' }), height: record('h1', { workingKey: 'h2', undoKey: 'h1' }) } } as unknown as MapsState;
    const bare = show(none);
    fireEvent.click(button('Restore original Normal'));
    fireEvent.click(button('Restore original Height'));
    expect(bare.controller.restoreOriginal).toHaveBeenCalledTimes(2);
    expect(strip()).toBeNull();
    cleanup();
    const withMasks = show(edited());
    dropOn(screen.getByRole('region', { name: 'Normal' }), [png('n.png')]);
    expect(withMasks.controller.dropFiles).toHaveBeenCalledTimes(1);
    expect(strip()).toBeNull();
  });
});

describe('materialgen/mask-notices R9 a dropped file asks first', () => {
  it('R9 a drop on the filled Color card is held; Yes hands the same files to the drop path once', () => {
    const { controller } = show(masked());
    const files = [png()];
    dropOn(colourCard(), files);
    expect(controller.dropFiles).not.toHaveBeenCalled();
    const asking = screen.getByRole('group', { name: 'A new albedo leaves the material masks out of date. Replace anyway?' });
    fireEvent.click(within(asking).getByRole('button', { name: 'Yes' }));
    expect(controller.dropFiles).toHaveBeenCalledTimes(1);
    expect(controller.dropFiles).toHaveBeenCalledWith('albedo', files);
    expect(strip()).toBeNull();
  });

  it('R9 No discards the files', () => {
    const { controller } = show(masked());
    dropOn(colourCard(), [png()]);
    fireEvent.click(within(strip()!).getByRole('button', { name: 'No' }));
    expect(controller.dropFiles).not.toHaveBeenCalled();
    expect(strip()).toBeNull();
  });

  it('R9 a drop on the Normal card goes straight through, and so does a drop with no masks', () => {
    const withMasks = show(masked());
    dropOn(colourCard('Normal'), [png()]);
    expect(withMasks.controller.dropFiles).toHaveBeenCalledWith('normal', expect.any(Array));
    cleanup();
    const none = show(unmasked);
    dropOn(colourCard(), [png()]);
    expect(none.controller.dropFiles).toHaveBeenCalledWith('albedo', expect.any(Array));
    expect(strip()).toBeNull();
  });
});

describe('materialgen/mask-notices R10 R11 R12 the strip and its requests', () => {
  it('R10 the strip is one full-width grid item directly under the first row of cards', () => {
    show(masked());
    fireEvent.click(button('Restore original Albedo'));
    const grid = document.querySelector('.map-grid') as HTMLElement;
    const kids = Array.from(grid.children) as HTMLElement[];
    const at = kids.indexOf(strip()!.closest('.map-grid > *') as HTMLElement);
    expect(at).toBe(2); // the Albedo and Normal cards fill the first row
    expect((kids[at] as HTMLElement).style.gridColumn).toBe('1 / -1');
    fireEvent.click(button('Restore original Albedo'));
    expect(screen.queryAllByRole('group', { name: /anyway\?/ })).toHaveLength(1);
  });

  it('R11 a drop after a restore replaces the strip and its files; Yes then runs only the drop', () => {
    const { controller } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    const files = [png('b.png')];
    dropOn(colourCard(), files);
    expect(strip()?.textContent).toContain('A new albedo');
    fireEvent.click(within(strip()!).getByRole('button', { name: 'Yes' }));
    expect(controller.restoreOriginal).not.toHaveBeenCalled();
    expect(controller.dropFiles).toHaveBeenCalledWith('albedo', files);
  });

  it('R12 a double click on Yes runs the action once', () => {
    const { controller } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    const yes = within(strip()!).getByRole('button', { name: 'Yes' });
    fireEvent.click(yes);
    fireEvent.click(yes);
    expect(controller.restoreOriginal).toHaveBeenCalledTimes(1);
  });

  it('R12 Yes is disabled while the Color map is busy', () => {
    const { controller, rerender } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    rerender(masked(), { controller: { ...controller, busy: new Set(['albedo']) } });
    expect((within(strip()!).getByRole('button', { name: 'Yes' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('materialgen/mask-notices R13 the request is dropped when the world moves', () => {
  it('R13 the Color map changing under it (an undo) drops the strip with no action', () => {
    const { controller, rerender } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    const undone = masked();
    (undone.maps.albedo as unknown as { workingKey: string }).workingKey = 'albedo1';
    rerender(undone);
    expect(strip()).toBeNull();
    expect(controller.restoreOriginal).not.toHaveBeenCalled();
  });

  it('R13 another map changing leaves it in place', () => {
    const { rerender } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    const other = masked();
    (other.maps.normal as unknown as { workingKey: string }).workingKey = 'n2';
    rerender(other);
    expect(strip()).not.toBeNull();
  });

  it('R13 the masks disappearing, the project turning read-only, or the Maps section collapsing drops it', () => {
    const a = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    a.rerender(unmasked);
    expect(strip()).toBeNull();
    cleanup();
    const b = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    b.rerender(masked(), { canWrite: false });
    expect(strip()).toBeNull();
    cleanup();
    show(masked());
    fireEvent.click(button('Restore original Albedo'));
    fireEvent.click(button('Maps')); // collapse
    fireEvent.click(button('Maps')); // and open again
    expect(strip()).toBeNull();
  });

  it('R13 opening a tool drops it, and it does not come back when the tool closes', () => {
    show(masked());
    fireEvent.click(button('Restore original Albedo'));
    fireEvent.click(button('Crop'));
    fireEvent.click(button('Cancel'));
    expect(strip()).toBeNull();
  });
});

describe('materialgen/mask-notices R1 R11 R9 review fixes', () => {
  it('R11 R1 a replacing request puts focus back on No, so Escape still answers it', () => {
    const { controller } = show(masked());
    fireEvent.click(button('Restore original Albedo'));
    act(() => button('Restore original Albedo').focus()); // the user goes back to the card
    dropOn(colourCard(), [png()]);
    expect(document.activeElement).toBe(within(strip()!).getByRole('button', { name: 'No' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(strip()).toBeNull();
    expect(controller.dropFiles).not.toHaveBeenCalled();
  });

  it('R9 a drop while the project is read-only or the Color map is busy goes to the controller, which refuses it in its own words', () => {
    const readOnly = show(masked(), { canWrite: false });
    dropOn(colourCard(), [png()]);
    expect(readOnly.controller.dropFiles).toHaveBeenCalledTimes(1);
    expect(strip()).toBeNull();
    cleanup();
    const busy = show(masked(), { busy: ['albedo'] });
    dropOn(colourCard(), [png()]);
    expect(busy.controller.dropFiles).toHaveBeenCalledTimes(1);
    expect(strip()).toBeNull();
  });
});

describe('materialgen/mask-notices R1 focus after the strip closes', () => {
  it('R1 No takes focus when the strip appears; after Yes, No or Escape focus is on the Color card', () => {
    show(masked());
    for (const close of ['Yes', 'No', 'Escape'] as const) {
      fireEvent.click(button('Restore original Albedo'));
      expect(document.activeElement).toBe(within(strip()!).getByRole('button', { name: 'No' }));
      if (close === 'Escape') fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      else fireEvent.click(within(strip()!).getByRole('button', { name: close }));
      expect(strip()).toBeNull();
      expect(colourCard().contains(document.activeElement)).toBe(true);
    }
  });
});

it('R2 R8 Push / pull warns about labels and invalidates the session if the source changes', () => {
  const { controller, rerender } = show(masked());
  fireEvent.click(button('Push / pull'));
  const dialog = screen.getByRole('region', { name: 'Push / pull' });
  expect(within(dialog).getByText(NOTE)).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
  const next = masked();
  next.maps.normal = record('replacement');
  rerender(next);
  expect(screen.queryByRole('region', { name: 'Push / pull' })).toBeNull();
  expect(controller.refuse).toHaveBeenCalledWith('The maps changed. Push / pull was cancelled.');
  expect(controller.applyEdits).not.toHaveBeenCalled();
});

it('R1 R8 Push / pull closes without writing when write access is revoked', () => {
  const { controller, rerender } = show(unmasked);
  fireEvent.click(button('Push / pull'));
  rerender(unmasked, {canWrite:false});
  expect(screen.queryByRole('region', { name: 'Push / pull' })).toBeNull();
  expect(controller.applyEdits).not.toHaveBeenCalled();
});
