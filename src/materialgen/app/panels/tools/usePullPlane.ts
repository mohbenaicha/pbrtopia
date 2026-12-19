import { useContext, useEffect, useRef, useState } from 'react';
import { loadPaintMaps } from '@mat/compositing';
import type { PullStroke } from '@mat/imageops';
import { readMapPixels, type MapsState } from '@mat/maps';
import { usePaintBridgeState, type PaintHost } from '@mat/preview';
import { PaintBridgeContext } from './PaintBridgeContext';
import { attachPullGestures, PULL_SHORTCUTS, type PullBrush } from './pullGestures';
import { createPullPlane } from './pullPlane';

interface PlaneInput {
  state: MapsState;
  readBlob(key: string): Promise<Blob | null>;
  brush: PullBrush;
  strokes: readonly PullStroke[];
  blocked: boolean;
  change(brush: PullBrush): void;
  drag(active: boolean): void;
  append(stroke: PullStroke): void;
  interrupt(): void;
  cancel(): Promise<boolean>;
}

/** Own the Plane for the lifetime of the panel, never retaining a host from before a mesh switch. */
export function usePullPlane(input: PlaneInput): boolean {
  const bridge = useContext(PaintBridgeContext);
  const { host, mesh } = usePaintBridgeState(bridge);
  const [ready, setReady] = useState(false);
  const current = useRef(input);
  current.current = input;
  const session = useRef<{ host: PaintHost; plane: ReturnType<typeof createPullPlane>; controls: ReturnType<typeof attachPullGestures> } | null>(null);
  useEffect(() => {
    let closed = false;
    const open = async (): Promise<void> => {
      const { state, readBlob } = current.current;
      if (!state.size || !(await bridge.showMesh('plane'))) throw new Error('Plane unavailable');
      if (closed) return;
      const planeHost = bridge.state().host;
      if (!planeHost) throw new Error('Preview unavailable');
      const { maps } = await loadPaintMaps(state, async (key) => {
        const image = await readMapPixels(await readBlob(key));
        if (!image) throw new Error('Map unavailable');
        return image;
      });
      if (closed) return;
      if (bridge.state().host !== planeHost || bridge.state().mesh !== 'plane') throw new Error('Plane changed');
      const plane = createPullPlane(planeHost, maps, state.size);
      try {
        const controls = attachPullGestures(planeHost, plane, () => current.current);
        session.current = { host: planeHost, plane, controls };
      } catch (error) {
        plane.dispose();
        throw error;
      }
      bridge.setShortcuts(PULL_SHORTCUTS);
      setReady(true);
    };
    bridge.setMeshGuard((next) => next === 'plane' ? Promise.resolve(true) : current.current.cancel());
    void open().catch(() => { if (!closed) current.current.interrupt(); });
    return () => {
      closed = true;
      bridge.setMeshGuard(null);
      bridge.setShortcuts(null);
      session.current?.controls.dispose();
      session.current = null;
    };
  }, [bridge]);
  useEffect(() => {
    if (ready && (host !== session.current?.host || mesh !== 'plane')) current.current.interrupt();
  }, [host, mesh, ready]);
  useEffect(() => { session.current?.plane.settle(input.strokes); }, [input.strokes]);
  useEffect(() => { session.current?.controls.refresh(); }, [input.brush]);
  return ready;
}
