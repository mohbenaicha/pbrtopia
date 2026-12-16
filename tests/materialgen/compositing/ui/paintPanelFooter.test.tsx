// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BRUSH } from '@mat/compositing/plan/brushParams';
import { EMPTY_PALETTE } from '@mat/compositing/session/palette';
import { PaintToolPanel } from '@mat/compositing/ui/PaintToolPanel';

afterEach(cleanup);

const panel = (footer?: React.ReactNode) => (
  <PaintToolPanel
    palette={EMPTY_PALETTE}
    occlusionNote={null}
    brush={DEFAULT_BRUSH}
    onBrushChange={vi.fn()}
    onPickShape={vi.fn()}
    onToggleShapeActive={vi.fn()}
    onRemoveShape={vi.fn()}
    onToggleInvert={vi.fn()}
    onPickMaterial={vi.fn()}
    onRemoveMaterial={vi.fn()}
    canUndo={false}
    canRedo={false}
    onUndo={vi.fn()}
    onRedo={vi.fn()}
    notice={null}
    error={null}
    busy={false}
    onDone={vi.fn()}
    onCancel={vi.fn()}
    {...(footer === undefined ? {} : { footer })}
  />
);

describe('materialgen/mask-notices R5 R6 the paint panel footer', () => {
  it('R5 a footer is drawn under the Cancel and Done row and leaves both buttons enabled', () => {
    render(panel(<p data-testid="masks-note">NOTE: material masks will not be updated</p>));
    const note = screen.getByTestId('masks-note');
    const actions = document.querySelector('.paint-panel__actions') as HTMLElement;
    expect(actions.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Done' }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('R5 without a footer nothing extra is drawn', () => {
    render(panel());
    expect(screen.queryByTestId('masks-note')).toBeNull();
  });
});
