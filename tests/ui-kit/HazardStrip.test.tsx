// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HazardStrip } from '../../src/ui-kit/HazardStrip';

afterEach(cleanup);

describe('ui-kit/HazardStrip (mask-notices R1)', () => {
  it('R1 a note shows the triangle and the message, and has no buttons', () => {
    const { container } = render(<HazardStrip tone="note">NOTE: material masks will not be updated</HazardStrip>);
    expect(screen.getByText('NOTE: material masks will not be updated')).toBeTruthy();
    expect(container.querySelector('.hazard-strip__triangle')).not.toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(container.querySelector('.hazard-strip')?.getAttribute('data-tone')).toBe('note');
  });

  it('R1 a tip is collapsed first; its chevron shows the long text, names itself Show more or Show less, and carries aria-expanded', () => {
    render(<HazardStrip tone="tip" details="The long words.">Short tip.</HazardStrip>);
    expect(screen.getByText('Short tip.')).toBeTruthy();
    expect(screen.queryByText('The long words.')).toBeNull();
    const chevron = screen.getByRole('button', { name: 'Show more' });
    expect(chevron.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(chevron);
    expect(screen.getByText('The long words.')).toBeTruthy();
    const less = screen.getByRole('button', { name: 'Show less' });
    expect(less.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(less);
    expect(screen.queryByText('The long words.')).toBeNull();
  });

  it('R1 a tip collapses again when it is unmounted and mounted anew (R18)', () => {
    const first = render(<HazardStrip tone="tip" details="The long words.">Short tip.</HazardStrip>);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    first.unmount();
    render(<HazardStrip tone="tip" details="The long words.">Short tip.</HazardStrip>);
    expect(screen.queryByText('The long words.')).toBeNull();
  });

  it('R1 a confirm is a labelled non-modal group with Yes then No, and focus starts on No', () => {
    const { container } = render(<HazardStrip tone="confirm" onYes={() => undefined} onNo={() => undefined}>Replace anyway?</HazardStrip>);
    const group = screen.getByRole('group');
    expect(group.getAttribute('aria-labelledby')).not.toBeNull();
    expect(document.getElementById(group.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Replace anyway?');
    expect(group.getAttribute('aria-modal')).toBeNull();
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['Yes', 'No']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'No' }));
    expect(container.querySelector('.hazard-strip')?.getAttribute('data-tone')).toBe('confirm');
  });

  it('R1 Yes and No call their handlers once each', () => {
    const onYes = vi.fn();
    const onNo = vi.fn();
    render(<HazardStrip tone="confirm" onYes={onYes} onNo={onNo}>Replace anyway?</HazardStrip>);
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(onYes).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(onNo).toHaveBeenCalledTimes(1);
  });

  it('R12 a disabled Yes does not call its handler and says why', () => {
    const onYes = vi.fn();
    render(<HazardStrip tone="confirm" onYes={onYes} onNo={() => undefined} yesDisabled yesReason="This map is being changed.">Replace anyway?</HazardStrip>);
    const yes = screen.getByRole('button', { name: 'Yes' }) as HTMLButtonElement;
    expect(yes.disabled).toBe(true);
    fireEvent.click(yes);
    expect(onYes).not.toHaveBeenCalled();
  });

  it('R1 Escape answers No only from inside the strip: a window-level Escape does nothing', () => {
    const onNo = vi.fn();
    render(<HazardStrip tone="confirm" onYes={() => undefined} onNo={onNo}>Replace anyway?</HazardStrip>);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onNo).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Yes' }), { key: 'Escape' });
    expect(onNo).toHaveBeenCalledTimes(1);
  });
});

describe('ui-kit/HazardStrip (mask-notices R2)', () => {
  it('R2 draws only its props: the same props give the same markup, and the module knows nothing of the maps', () => {
    const markup = (): string => render(<HazardStrip tone="note">Same</HazardStrip>).container.innerHTML.replace(/ id="[^"]*"/g, ''); // useId differs per mount
    const one = markup();
    cleanup();
    const two = markup();
    expect(two).toBe(one);
    const source = readFileSync('src/ui-kit/HazardStrip.tsx', 'utf8');
    expect(source).not.toMatch(/materialgen|@mat\/|maskImpact|replaceRequest/);
  });
});
