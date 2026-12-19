// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CLONE_SETTINGS } from '@mat/compositing/clone/createCloneEngine';
import { CloneControls } from '@mat/compositing/ui/CloneControls';
import type { CloneView } from '@mat/compositing/ui/createCloneMode';
import { ModeSwitch } from '@mat/compositing/ui/ModeSwitch';
import { DEFAULT_BRUSH } from '@mat/compositing/plan/brushParams';
import { EMPTY_PALETTE } from '@mat/compositing/session/palette';
import { PaintToolPanel } from '@mat/compositing/ui/PaintToolPanel';

afterEach(cleanup);

const view: CloneView = { phase: 'highlight', canClone: false, canConfirm: false, cloneBlocked: 'empty', confirmBlocked: null, scalePercent: null, settings: DEFAULT_CLONE_SETTINGS };

describe('clone R26: pill toggles, not segmented groups', () => {
  it('TestCloneR26_the_tool_choice_is_one_Mode_switch_named_for_the_active_tool_with_a_rule_under_it', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ModeSwitch tool="stamp" locked={false} onChange={onChange} />);
    const toggle = screen.getByRole('switch', { name: 'Mode (Stamp)' }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(document.querySelector('hr.mode-switch__rule')).not.toBeNull();
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenLastCalledWith('clone');
    rerender(<ModeSwitch tool="clone" locked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Mode (Clone)' }));
    expect(onChange).toHaveBeenLastCalledWith('stamp');
  });

  it('TestCloneR26_a_floating_copy_disables_the_tool_switch', () => {
    render(<ModeSwitch tool="clone" locked onChange={vi.fn()} />);
    expect((screen.getByRole('switch', { name: 'Mode (Clone)' }) as HTMLInputElement).disabled).toBe(true);
  });

  it('TestCloneR18_Clone_and_Confirm_are_two_secondary_buttons_in_one_row', () => {
    render(<CloneControls view={view} size={0.1} onSize={vi.fn()} onSettings={vi.fn()} onScale={vi.fn()} onClone={vi.fn()} onConfirm={vi.fn()} />);
    const row = document.querySelector('.clone-controls__buttons') as HTMLElement;
    const buttons = [...row.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Clone', 'Confirm']);
    expect(buttons.map((b) => b.getAttribute('data-variant'))).toEqual(['secondary', 'secondary']);
  });

  it('TestCloneR18_Done_is_the_only_primary_button_in_the_Clone_panel_and_follows_Cancel_in_its_own_row', () => {
    render(<PaintToolPanel palette={EMPTY_PALETTE} brush={DEFAULT_BRUSH} occlusionNote={null} onBrushChange={vi.fn()} onPickShape={vi.fn()} onToggleShapeActive={vi.fn()} onRemoveShape={vi.fn()} onToggleInvert={vi.fn()} onPickMaterial={vi.fn()} onRemoveMaterial={vi.fn()}
      canUndo={false} canRedo={false} onUndo={vi.fn()} onRedo={vi.fn()} notice={null} error={null} busy={false} onDone={vi.fn()} onCancel={vi.fn()}
      clone={{ tool: 'clone', view, onToolChange: vi.fn(), onSettings: vi.fn(), onScale: vi.fn(), onClone: vi.fn(), onConfirm: vi.fn() }} />);
    const primary = [...document.querySelectorAll('button[data-variant="primary"]')].map((b) => b.textContent);
    expect(primary).toEqual(['Done']);
    const actions = document.querySelector('.paint-panel__actions') as HTMLElement;
    expect([...actions.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Cancel', 'Done']);
  });

  it('TestCloneR26_the_brush_shape_is_one_Square_switch', () => {
    const onSettings = vi.fn();
    render(<CloneControls view={view} size={0.1} onSize={vi.fn()} onSettings={onSettings} onScale={vi.fn()} onClone={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    const square = screen.getByRole('switch', { name: 'Square' }) as HTMLInputElement;
    expect(square.checked).toBe(false);
    fireEvent.click(square);
    expect(onSettings).toHaveBeenLastCalledWith({ shape: 'square' });
  });
});

describe('clone R31: Alt sets Strength', () => {
  it('TestCloneR31_the_shortcuts_panel_lists_Alt_up_down_for_Strength_and_Alt_sideways_for_size', async () => {
    const { CLONE_SHORTCUTS } = await import('@mat/compositing/ui/paintShortcuts');
    const entries = Object.fromEntries(CLONE_SHORTCUTS.entries.map((e) => [e.keys, e.action]));
    expect(entries['Alt + move up / down']).toBe('Change Strength');
    expect(entries['Alt + move sideways']).toMatch(/size/);
  });
});
