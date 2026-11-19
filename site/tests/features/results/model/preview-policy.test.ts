import { describe, it } from '@effect/vitest';
import { Array, Option, Result, Schema, Struct } from 'effect';
import { expect } from 'vite-plus/test';

import { offeredWidths } from '#tests/helpers/preview-views.ts';
import { type PreviewRequest, PreviewRequestSchema, previewSpec, PreviewViewSchema } from '@/features/results/model/preview-policy';
import { GALLERY_PREVIEW_WIDTHS, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';

/**
 * Requested widths from zero to well past the largest offered width.
 */
const RequestedWidth = Schema.Int.check(Schema.isBetween({ maximum: 4096, minimum: 0 }));

/**
 * Decodes a preview URL's query text into the request it names.
 */
const decodeQuery = Schema.decodeUnknownResult(Schema.fromURLSearchParams(PreviewRequestSchema));

/**
 * The width a preview request resolves to, if Studio serves it.
 */
const servedWidth = (request: PreviewRequest) => {
  return Option.map(Result.getSuccess(previewSpec(request)), Struct.get('width'));
};

describe('Preview requests', () => {
  it.prop('serves exactly the widths offered for a view', { view: PreviewViewSchema, width: RequestedWidth }, ({ view, width }) => {
    return Option.isSome(servedWidth({ view, width })) === Array.contains(offeredWidths(view), width);
  });

  it.prop('reads the view and width a query names', { view: PreviewViewSchema, width: RequestedWidth }, ({ view, width }) => {
    return Option.exists(Result.getSuccess(decodeQuery(new URLSearchParams({ view, width: `${width}` }))), (request) => {
      return request.view === view && request.width === width;
    });
  });

  it('reads a query without a view as the detail view at its default width', () => {
    expect(Result.getSuccess(decodeQuery(new URLSearchParams()))).toStrictEqual(Option.some({ view: 'detail' }));
  });

  it('gives each view and width its own cache key', () => {
    const keys = Array.flatMap(PreviewViewSchema.literals, (view) => {
      return Array.getSomes(
        Array.map(offeredWidths(view), (width) => {
          return Option.map(Result.getSuccess(previewSpec({ view, width })), Struct.get('key'));
        }),
      );
    });

    expect(Array.dedupe(keys)).toHaveLength(PREVIEW_WIDTHS.length + GALLERY_PREVIEW_WIDTHS.length);
  });

  it.each([
    ['detail', 960],
    ['gallery', 480],
  ] as const)('serves the %s view at %d pixels when no width is given', (view, width) => {
    expect(servedWidth({ view })).toStrictEqual(Option.some(width));
  });

  it.each(['width=', 'width=%20', 'width=%20320', 'width=0x1E0', 'width=1e3', 'width=-480', 'width=480.0', 'width=NaN', 'width=320px', 'width=320&width=480', 'view=untrusted'])('rejects the query %j', (query) => {
    expect(Result.isFailure(decodeQuery(new URLSearchParams(query)))).toBe(true);
  });
});
