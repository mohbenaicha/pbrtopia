import type { WebGLRenderTarget } from 'three';
import { MAX_PREVIEW_SIZE } from '../filters/filterSession';
import { ImageTooLargeError, type MapInput } from '../geometry/geometryOps';
import type { GpuContext } from '../gpu/gpuContext';
import { fromRgba, toRgba, type PixelImage } from '../gpu/pixelFormats';
import { PULL_FRAGMENT } from './pullShader';
import { MAX_STROKES, type PullStroke } from './strokes';

export interface PullRenderer {
  drawPlane(strokes: readonly PullStroke[], target: WebGLRenderTarget): void;
  previewSize: number;
  preview(strokes: readonly PullStroke[], guidePixel: number): Promise<Uint8Array>;
  renderFinal(strokes: readonly PullStroke[]): Promise<PixelImage>;
  close(): void;
}

/** A single map stays uploaded across pointer moves. Only the active stroke prefix is sampled. */
export function createPullRenderer(gpu: GpuContext, { image, kind }: MapInput): PullRenderer {
  const { width, height, channels } = image;
  if (width !== height || width > gpu.maxTextureSize()) throw new ImageTooLargeError();
  const previewSize = Math.min(width, MAX_PREVIEW_SIZE);
  const albedo = kind === 'albedo';
  const source = gpu.upload(toRgba(image), width, height, { decodeSrgb: albedo });
  const uniforms = {
    plane: { value: false },
    picture: { value: source }, albedo: { value: albedo }, normalMap: { value: kind === 'normal' },
    guidePixel: { value: 0 }, count: { value: 0 },
    strokes: { value: new Float32Array(MAX_STROKES * 4) },
    radii: { value: new Float32Array(MAX_STROKES) },
    details: { value: new Float32Array(MAX_STROKES) },
  };
  const pass = gpu.createPass(PULL_FRAGMENT, uniforms);
  let closed = false;
  function draw(strokes: readonly PullStroke[], target: WebGLRenderTarget, guidePixel: number, plane: boolean): void {
    if (closed || strokes.length > MAX_STROKES) throw new Error('Invalid push / pull session.');
    uniforms.count.value = strokes.length;
    uniforms.guidePixel.value = guidePixel;
    uniforms.plane.value = plane;
    strokes.forEach(({ x, y, dx, dy, radius, detail }, i) => {
      uniforms.strokes.value.set([x, y, dx, dy], i * 4);
      uniforms.radii.value[i] = radius;
      uniforms.details.value[i] = detail;
    });
    gpu.run(pass, target);
  }
  async function render(strokes: readonly PullStroke[], size: number, guidePixel: number): Promise<Uint8Array> {
    const lease = gpu.pool.acquire('rgba8', size, size);
    try {
      draw(strokes, lease.target, guidePixel, false);
      return await gpu.read(lease.target);
    } finally {
      lease.release();
    }
  }
  return {
    drawPlane: (strokes, target) => draw(strokes, target, 0, true),
    previewSize,
    preview: (strokes, guidePixel) => render(strokes, previewSize, guidePixel),
    async renderFinal(strokes) {
      const rgba = await render(strokes, width, 0);
      return channels === 4 ? { width, height, channels, data: rgba } : fromRgba(rgba, width, height, channels);
    },
    close() {
      if (closed) return;
      closed = true;
      gpu.releasePass(pass);
      source.dispose();
    },
  };
}
