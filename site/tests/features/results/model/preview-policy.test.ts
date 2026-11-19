import { describe, it } from '@effect/vitest';
import { Array, Equal, Option, Result, Schema, Struct } from 'effect';
import { expect } from 'vite-plus/test';

import { offeredWidths, View } from '#tests/helpers/preview-views.ts';
import { previewSpec } from '@/features/results/model/preview-policy';
import { GALLERY_PREVIEW_WIDTHS, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';

/**
 * Requested widths from zero to well past the largest offered width.
 */
const RequestedWidth = Schema.Int.check(Schema.isBetween({ maximum: 4096, minimum: 0 }));

/**
 * The width a preview request resolves to, if Studio serves it.
 */
const servedWidth = (width: number | string | undefined, view: string) => {
  return Option.map(Result.getSuccess(previewSpec(width, view)), (spec) => {
    return spec.width;
  });
};

describe('Preview requests', () => {
  it.prop('serves exactly the widths offered for a view', { view: View, width: RequestedWidth }, ({ view, width }) => {
    return Option.isSome(servedWidth(width, view)) === Array.contains(offeredWidths(view), width);
  });

  it.prop('reads a width given as query text like the number it names', { view: View, width: RequestedWidth }, ({ view, width }) => {
    return Equal.equals(servedWidth(`${width}`, view), servedWidth(width, view));
  });

  it('gives each view and width its own cache key', () => {
    const keys = Array.flatMap(View.literals, (view) => {
      return Array.getSomes(
        Array.map(offeredWidths(view), (width) => {
          return Option.map(Result.getSuccess(previewSpec(width, view)), Struct.get('key'));
        }),
      );
    });

    expect(Array.dedupe(keys)).toHaveLength(PREVIEW_WIDTHS.length + GALLERY_PREVIEW_WIDTHS.length);
  });

  it.each([
    ['detail', 960],
    ['gallery', 480],
  ])('serves the %s view at %d pixels when no width is given', (view, width) => {
    expect(servedWidth(undefined, view)).toStrictEqual(Option.some(width));
  });

  it.each(['NaN', '', '320px'])('rejects the width text %j', (width) => {
    expect(Result.isFailure(previewSpec(width))).toBe(true);
  });

  it('rejects a view it does not render', () => {
    expect(Result.isFailure(previewSpec(320, 'untrusted'))).toBe(true);
  });
});
