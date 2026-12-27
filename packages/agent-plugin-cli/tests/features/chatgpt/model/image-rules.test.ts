import { assert, describe, it } from '@effect/vitest';
import { ByteSize, Function, Result } from 'effect';

import { requireImage } from '#src/features/chatgpt/model/image-rules.ts';
import { pngBytes, svgBytes } from '#tests/helpers/image-bytes.ts';
import { jpegBytes, problemOf } from '#tests/helpers/raster-bytes.ts';

/**
 * The code of a refused image, or an empty text for an accepted one.
 */
const codeOf = (path: string, bytes: Uint8Array) => {
  return Result.match(requireImage(path, bytes), {
    onFailure: (problem) => {
      return problem.code;
    },
    onSuccess: Function.constant(''),
  });
};

describe('requireImage', () => {
  it('reads the format and size of an accepted image', () => {
    assert.deepStrictEqual(
      requireImage('icon.png', pngBytes(64, 64)),
      Result.succeed({
        format: 'png',
        height: 64,
        width: 64,
      }),
    );
    assert.deepStrictEqual(
      requireImage('icon.svg', svgBytes(48, 48)),
      Result.succeed({
        format: 'svg',
        height: 48,
        width: 48,
      }),
    );
  });

  it('takes the format from the extension, in any case, with jpg and jpeg alike', () => {
    assert.strictEqual(codeOf('a.JPG', jpegBytes(64, 64)), '');
    assert.strictEqual(codeOf('a.jpeg', jpegBytes(64, 64)), '');
    assert.strictEqual(codeOf('dir.v2/a.PNG', pngBytes(64, 64)), '');
  });

  it('refuses an extension the host does not take, or none', () => {
    assert.strictEqual(codeOf('icon.gif', pngBytes(64, 64)), 'image_file_format_unsupported');
    assert.strictEqual(codeOf('icon', pngBytes(64, 64)), 'image_file_format_unsupported');
  });

  it('refuses a file over 5 MiB and names both sizes', () => {
    const result = requireImage('icon.png', new Uint8Array(ByteSize.toNumberUnsafe(ByteSize.mebibytes(5)) + 1));

    assert.strictEqual(problemOf(result).code, 'image_file_too_large');
    assert.match(problemOf(result).message, /at most/u);
  });

  it('accepts a file of exactly 5 MiB as far as size goes', () => {
    assert.notStrictEqual(codeOf('icon.png', new Uint8Array(ByteSize.toNumberUnsafe(ByteSize.mebibytes(5)))), 'image_file_too_large');
  });

  it('refuses sides that are not square, too small or, for raster images, too large', () => {
    assert.strictEqual(codeOf('a.png', pngBytes(64, 48)), 'raster_image_not_square');
    assert.strictEqual(codeOf('a.png', pngBytes(47, 47)), 'raster_image_dimensions_too_small');
    assert.strictEqual(codeOf('a.png', pngBytes(4096, 4096)), '');
    assert.strictEqual(codeOf('a.png', pngBytes(4097, 4097)), 'raster_image_dimensions_too_large');
    assert.strictEqual(codeOf('a.svg', svgBytes(64, 48)), 'svg_dimensions_not_square');
    assert.strictEqual(codeOf('a.svg', svgBytes(47, 47)), 'svg_dimensions_too_small');
    assert.strictEqual(codeOf('a.svg', svgBytes(8192, 8192)), '');
  });

  it('words a side problem with the found size', () => {
    const result = requireImage('a.png', pngBytes(64, 48));

    assert.strictEqual(problemOf(result).message, 'must be square, not 64x48');
  });
});
