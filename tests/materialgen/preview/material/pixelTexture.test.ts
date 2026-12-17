import { describe, expect, it } from 'vitest';
import { toRgbaBytes } from '../../../../src/materialgen/preview/material/pixelTexture';
import type { PixelImage } from '../../../../src/materialgen/maps/png/pngCodec';

const image = (width: number, height: number, channels: 1 | 3 | 4, data: number[]): PixelImage => ({ width, height, channels, data: Uint8Array.from(data) });

/** The meaning of R65 written the slow, obvious way. */
function expectedRgba(picture: PixelImage): number[] {
  const out: number[] = [];
  for (let pixel = 0; pixel < picture.width * picture.height; pixel += 1) {
    const at = pixel * picture.channels;
    if (picture.channels === 1) out.push(picture.data[at]!, picture.data[at]!, picture.data[at]!, 255);
    else if (picture.channels === 3) out.push(picture.data[at]!, picture.data[at + 1]!, picture.data[at + 2]!, 255);
    else out.push(picture.data[at]!, picture.data[at + 1]!, picture.data[at + 2]!, picture.data[at + 3]!);
  }
  return out;
}

describe('materialgen/preview R65 texture bytes', () => {
  it('R65 a 4 channel picture is its own array', () => {
    const picture = image(2, 1, 4, [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(toRgbaBytes(picture)).toBe(picture.data);
  });

  it('R65 a 3 channel picture gets alpha 255, a 1 channel picture is spread over R, G and B with alpha 255', () => {
    expect(Array.from(toRgbaBytes(image(2, 1, 3, [1, 2, 3, 4, 5, 6])))).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
    expect(Array.from(toRgbaBytes(image(2, 1, 1, [9, 10])))).toEqual([9, 9, 9, 255, 10, 10, 10, 255]);
  });

  it('R65 the bytes are the same as the plain definition for odd sizes and every value, 0 and 255 included', () => {
    for (const channels of [1, 3] as const) {
      for (const [width, height] of [[1, 1], [3, 5], [7, 1], [1, 9], [17, 13]] as const) {
        const data = Array.from({ length: width * height * channels }, (_, index) => (index * 37 + (index % 3 === 0 ? 255 : 0)) & 255);
        const picture = image(width, height, channels, data);
        const rgba = toRgbaBytes(picture);
        expect(rgba).toBeInstanceOf(Uint8Array);
        expect(rgba.length).toBe(width * height * 4);
        expect(Array.from(rgba)).toEqual(expectedRgba(picture));
      }
    }
  });

  it('R65 an empty picture gives no bytes', () => {
    expect(toRgbaBytes(image(0, 0, 3, [])).length).toBe(0);
  });
});
