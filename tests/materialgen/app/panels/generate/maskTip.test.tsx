// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GenerationPlan, SheetSettings } from '@mat/generation/plan/planTypes';
import { GenerateSection } from '@mat/app/panels/generate/GenerateSection';
import { idleRun, makeGenerationPanel } from './fakeGeneration';

afterEach(cleanup);

const gemini: SheetSettings = { provider: 'gemini', modelId: 'gemini-nano-banana-2.1', resolutionKey: '1K', quality: 'minimal' };
const combined: GenerationPlan = { images: [{ maps: ['albedo', 'height'], settings: gemini }], decomposition: gemini };
const alone: GenerationPlan = { images: [], decomposition: gemini };
const TIP = "Tip: it's advised to generate Metal-Roughness separately.";
const LONG = 'Generate Color and Height, edit for seams, stamp and clone until you are happy with the result, then generate Metal-Roughness, which makes a fixed set of segmentation masks.';

const show = (plan: GenerationPlan, running = false) =>
  render(<GenerateSection generation={makeGenerationPanel({ plan, run: running ? { running: true, progress: { finished: 0, total: 2 } } : {} })} prompt="brick wall" canWrite />);

describe('materialgen/mask-notices R17 R18 the Generate tip', () => {
  it('R17 shows collapsed above the Generate button when Metal-Roughness is planned with maps', () => {
    show(combined);
    const tip = screen.getByText(TIP);
    const generate = screen.getByRole('button', { name: 'Generate' });
    expect(tip.compareDocumentPosition(generate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // above the button
    expect(screen.queryByText(LONG)).toBeNull();
  });

  it('R17 is not shown for Metal-Roughness alone, for a plan without it, or while a run goes', () => {
    show(alone);
    expect(screen.queryByText(TIP)).toBeNull();
    cleanup();
    show({ images: [{ maps: ['albedo'], settings: gemini }], decomposition: null });
    expect(screen.queryByText(TIP)).toBeNull();
    cleanup();
    show(combined, true);
    expect(screen.queryByText(TIP)).toBeNull();
  });

  it('R18 the chevron shows the long text and hides it again', () => {
    show(combined);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(screen.getByText(LONG)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.queryByText(LONG)).toBeNull();
  });

  it('R18 the expanded state ends when the tip goes (the run starts) and the tip returns collapsed', () => {
    const generation = makeGenerationPanel({ plan: combined });
    const view = render(<GenerateSection generation={generation} prompt="brick wall" canWrite />);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    view.rerender(<GenerateSection generation={{ ...generation, run: idleRun({ running: true, progress: { finished: 0, total: 2 } }) }} prompt="brick wall" canWrite />);
    expect(screen.queryByText(TIP)).toBeNull();
    view.rerender(<GenerateSection generation={generation} prompt="brick wall" canWrite />);
    expect(screen.getByText(TIP)).toBeTruthy();
    expect(screen.queryByText(LONG)).toBeNull();
  });
});
