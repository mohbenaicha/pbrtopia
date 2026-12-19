import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, WebGLRenderTarget, type Texture } from 'three';
import { createGpuContext, createPullRenderer, type PullRenderer, type PullStroke } from '@mat/imageops';
import { createSurfacePointer, type LoadedPaintMaps } from '@mat/compositing';
import type { PaintHost, PaintTextures } from '@mat/preview';
import { createPullGuides } from './pullGuides';

type Slot = keyof PaintTextures;

/** Keep the four Paint bindings on the viewport GPU. Only picking needs CPU height samples. */
export function createPullPlane(host: PaintHost, maps: LoadedPaintMaps['maps'], side: number) {
  const gpu = createGpuContext(host.renderer);
  const layers = new Map<Slot, { renderer: PullRenderer; target: WebGLRenderTarget }>();
  const textures: Partial<Record<Slot, Texture>> = {};
  const release = (): void => {
    for (const { renderer, target } of layers.values()) {
      renderer.close();
      target.dispose();
    }
    gpu.dispose();
  };
  try {
    for (const slot of ['albedo', 'height', 'normal', 'orm'] as const) {
      const data = maps[slot];
      if (!data) continue;
      const channels = slot === 'height' ? 1 : 4;
      if (data.length !== side * side * channels) throw new Error('Map size changed');
      const renderer = createPullRenderer(gpu, {
        image: { data, width: side, height: side, channels },
        kind: slot === 'orm' ? 'rough' : slot,
      });
      const target = new WebGLRenderTarget(side, side, {
        depthBuffer: false, colorSpace: slot === 'albedo' ? SRGBColorSpace : NoColorSpace,
        wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
        generateMipmaps: true, anisotropy: 8,
      });
      textures[slot] = target.texture;
      layers.set(slot, { renderer, target });
    }
    if (!layers.size) throw new Error('Missing maps');
  } catch (error) {
    release();
    throw error;
  }
  const height = layers.get('height')?.target;
  const proxyPass = height && gpu.createPass(
    'uniform sampler2D heights; varying vec2 vUv; void main(){gl_FragColor=texture2D(heights,vUv);}',
    { heights: { value: height.texture } },
  );
  const surface = createSurfacePointer({
    host,
    readProxy(size) {
      if (!proxyPass) return null;
      const lease = gpu.pool.acquire('rgba8', size, size);
      try {
        gpu.run(proxyPass, lease.target);
        const rgba = new Uint8Array(size * size * 4);
        host.renderer.readRenderTargetPixels(lease.target, 0, 0, size, size, rgba);
        const red = new Uint8Array(size * size);
        for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4]!;
        return red;
      } finally {
        lease.release();
      }
    },
  });
  const guides = createPullGuides(host, textures.height);
  let frame = 0;
  let pending: readonly PullStroke[] = [];
  const draw = (): void => {
    frame = 0;
    for (const { renderer, target } of layers.values()) renderer.drawPlane(pending, target);
    host.invalidate();
  };
  const dispose = (): void => {
    cancelAnimationFrame(frame);
    guides.dispose();
    host.scene.setPaintTextures(null);
    release();
  };
  try {
    draw();
    host.scene.setPaintTextures(textures);
    surface.refresh();
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    surface, guides, dispose,
    preview(strokes: readonly PullStroke[]) {
      pending = strokes;
      if (!frame) frame = requestAnimationFrame(draw);
    },
    settle(strokes: readonly PullStroke[]) {
      cancelAnimationFrame(frame);
      pending = strokes;
      draw();
      surface.refresh();
    },
  };
}
