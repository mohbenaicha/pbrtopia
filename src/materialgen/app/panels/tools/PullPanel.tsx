import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ConfirmDialog, DISCLOSURE_ICON_PIXELS, Icon, IconButton, Slider } from '@shared/ui-kit';
import { appendStroke, editKindOf, MAX_STROKES, type PullHistory } from '@mat/imageops';
import { kindLabel, MAP_KINDS, readMapPixels, type MapKind, type MapsController, type MapsState } from '@mat/maps';
import type { ColorMode } from '@mat/storage';
import { applyGeometryOp } from '../../imageops/applyGeometryOp';
import type { ImageopsSessions } from '../../imageops/useImageopsSessions';
import { READ_ONLY_REASON } from '../generateReason';
import { mapsSignature } from './mapsSignature';
import { masksNoteFor } from './MasksNote';
import { isEditableTarget } from '@mat/compositing';
import { usePullPlane } from './usePullPlane';
import './pullPanel.css';

interface PullPanelProps {
  state: MapsState;
  colorMode: ColorMode;
  controller: MapsController;
  canWrite: boolean;
  readBlob(key: string): Promise<Blob | null>;
  openPull: ImageopsSessions['openPull'];
  onClose(): void;
}

function pictureKinds(state: MapsState): MapKind[] {
  return MAP_KINDS.filter((kind) => state.maps[kind] && editKindOf(kind) !== null);
}

export function PullButton({ state, canWrite, busy, opOpen, onOpen }: Pick<PullPanelProps, 'state' | 'canWrite'> & { busy: boolean; opOpen: boolean; onOpen(): void }): React.JSX.Element {
  const reason = !canWrite ? READ_ONLY_REASON : !state.size || !pictureKinds(state).length ? 'There are no maps yet.'
    : opOpen ? 'Another edit is open. Apply or cancel it first.' : busy ? 'The maps are being changed.' : undefined;
  return <IconButton label="Push / pull" hint="Drag texture details across all picture maps together." icon={<Icon name="move" size={DISCLOSURE_ICON_PIXELS} />}
    disabled={!!reason} {...(reason ? { disabledReason: reason } : {})} onClick={onOpen} />;
}

export function PullPanel({ state, colorMode, controller, canWrite, readBlob, openPull, onClose }: PullPanelProps): React.JSX.Element {
  const [opening] = useState(() => ({ signature: mapsSignature(state), readBlob }));
  const [brush, setBrush] = useState({ radius: 28, strength: 85, detail: 75 });
  const [ask, setAsk] = useState(false);
  const answer = useRef<((discard: boolean) => void) | null>(null);
  const [history, setHistory] = useState<PullHistory>({ strokes: [], position: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  const submitting = useRef(false);
  const committing = useRef(false);
  const stale = !canWrite || mapsSignature(state) !== opening.signature;
  const valid = useRef(true);
  valid.current = !stale;
  const active = useMemo(() => history.strokes.slice(0, history.position), [history]);
  const blocked = dragging || saving || ask;
  const cancel = async (): Promise<boolean> => {
    if (submitting.current || answer.current) return false;
    if (active.length) {
      setAsk(true);
      const discard = await new Promise<boolean>((resolve) => { answer.current = resolve; });
      answer.current = null;
      setAsk(false);
      if (!discard) return false;
    }
    onClose();
    return true;
  };
  const ready = usePullPlane({
    state, readBlob: opening.readBlob, brush, strokes: active, blocked: saving || ask || stale,
    change: setBrush, drag: setDragging, cancel,
    append: (stroke) => setHistory((h) => appendStroke(h, stroke)),
    interrupt: () => {
      onClose();
      controller.refuse('Push / pull needs an available Plane and readable maps. Nothing was saved.');
    },
  });
  const canApply = ready && !blocked && !stale && active.length > 0 && controller.busy.size === 0;
  const seek = (delta: number): void => setHistory((h) => ({ ...h, position: Math.max(0, Math.min(h.strokes.length, h.position + delta)) }));

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; answer.current?.(false); };
  }, []);
  useEffect(() => {
    if (!stale || committing.current) return;
    onClose();
    controller.refuse(canWrite ? 'The maps changed. Push / pull was cancelled.' : READ_ONLY_REASON);
  }, [stale, canWrite, controller, onClose, saving]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target) || document.querySelector('[role="dialog"]')) return;
      if (event.key === 'Escape' && !blocked) { event.preventDefault(); void cancel(); return; }
      const key = event.key.toLowerCase();
      if (!(event.ctrlKey || event.metaKey) || (key !== 'z' && key !== 'y')) return;
      event.preventDefault();
      if (!blocked && !event.repeat) seek(event.shiftKey || key === 'y' ? 1 : -1);
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  });

  const apply = async (): Promise<void> => {
    if (!canApply || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const outcome = await applyGeometryOp({
        state, label: 'Push / pull', kindLabel: (k) => kindLabel(k, colorMode),
        ports: {
          readPixels: async (key) => mounted.current && valid.current ? readMapPixels(await opening.readBlob(key)) : null,
          transform: async (image, editKind) => {
            if (!mounted.current || !valid.current) throw new Error('Session closed');
            const renderer = openPull({ image, kind: editKind });
            try {
              return await renderer.renderFinal(active);
            } finally {
              renderer.close();
            }
          },
          applyEdits: async (edits, label, grouped) => {
            if (!mounted.current || !valid.current) return false;
            committing.current = true;
            return controller.applyEdits(edits, label, grouped);
          },
        },
      });
      if (!mounted.current) return;
      if (outcome.ok) return onClose();
      setError(outcome.message ?? 'Could not save changes. Try again.');
    } catch {
      setError('Could not apply Push / pull. Check the maps and try again.');
    } finally {
      submitting.current = false;
      committing.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <section className="pull-panel" aria-label="Push / pull" aria-busy={saving || !ready}>
      <strong>Push / pull</strong>
      {!ready && <span role="status">Opening Plane…</span>}
      <div className="pull-history">
        <IconButton label="Undo" icon={<Icon name="undo" size={16} />} disabled={blocked || !active.length} onClick={() => seek(-1)} />
        <IconButton label="Redo" icon={<Icon name="redo" size={16} />} disabled={blocked || history.position === history.strokes.length} onClick={() => seek(1)} />
      </div>
      <Slider label="Brush radius" min={4} max={120} value={brush.radius} format={(v) => v + ' px'} disabled={blocked}
        hint="Hold Alt and move sideways to resize." onChange={(radius) => setBrush({ ...brush, radius })} />
      <Slider label="Strength" min={5} max={100} value={brush.strength} format={(v) => v + '%'} disabled={blocked}
        hint="Hold Alt and move up or down to change strength." onChange={(strength) => setBrush({ ...brush, strength })} />
      <Slider label="Preserve Detail" min={0} max={100} value={brush.detail} format={(v) => v + '%'} disabled={blocked}
        hint="Higher values spread the pull over a wider area and restore fine contrast." onChange={(detail) => setBrush({ ...brush, detail })} />
      {active.length === MAX_STROKES && <span role="status">64 strokes reached. Apply or undo to continue.</span>}
      {error && <span role="alert">{error}</span>}
      <div className="tool-panel__actions">
        <Button variant="secondary" disabled={saving} onClick={() => void cancel()}>Cancel</Button>
        <Button variant="primary" disabled={!canApply} loading={saving} onClick={() => void apply()}>Done</Button>
      </div>
      {masksNoteFor(state)}
      <ConfirmDialog open={ask} title="Discard the pulls?" confirmLabel="Discard" busy={false}
        onCancel={() => answer.current?.(false)} onConfirm={() => answer.current?.(true)}>
        <p>The strokes in this session will be lost.</p>
      </ConfirmDialog>
    </section>
  );
}
