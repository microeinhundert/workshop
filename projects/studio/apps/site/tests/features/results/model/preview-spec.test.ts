import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Result, Schema, Struct, Tuple } from 'effect';
import { Url, UrlParams } from 'effect/http';

import { type PreviewRequest, PreviewRequestSchema, requirePreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { DETAIL_PREVIEW_WIDTHS, PREVIEW_VERSION, TILE_PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';
import { PreviewViewSchema } from '#src/shared/model/preview-view.ts';
import { offeredWidths } from '#tests/helpers/preview-views.ts';

/**
 * Requested widths from zero to well past the largest offered width.
 */
const RequestedWidth = Schema.Int.check(
  Schema.isBetween({
    maximum: 4096,
    minimum: 0,
  }),
);

/**
 * Decodes the parameters of a preview URL's query into the request it names, as the image route reads them.
 */
const decodeQuery = Schema.decodeResult(Schema.RecordFromUrlParams.pipe(Schema.decodeTo(PreviewRequestSchema)));

/**
 * The parameters of a preview URL with the given query text.
 */
const queryParams = (query: string) => {
  return Url.fromString(`https://studio.example/image?${query}`).pipe(Result.getOrThrow, Url.urlParams);
};

/**
 * The width a preview request resolves to, if Studio serves it.
 */
const servedWidth = (request: PreviewRequest) => {
  return Option.map(Result.getSuccess(requirePreviewSpec(request)), Struct.get('width'));
};

describe('Preview spec', () => {
  it.prop(
    'serves exactly the widths offered for a view',
    {
      view: PreviewViewSchema,
      width: RequestedWidth,
    },
    ({ view, width }) => {
      return (
        Option.isSome(
          servedWidth({
            version: PREVIEW_VERSION,
            view,
            width,
          }),
        ) === Array.contains(offeredWidths(view), width)
      );
    },
  );

  it.prop(
    'reads the view and width a query names',
    {
      view: PreviewViewSchema,
      width: RequestedWidth,
    },
    ({ view, width }) => {
      return UrlParams.fromInput({
        version: PREVIEW_VERSION,
        view,
        width: `${width}`,
      }).pipe(
        decodeQuery,
        Result.getSuccess,
        Option.exists((request) => {
          return request.view === view && request.width === width;
        }),
      );
    },
  );

  it('reads a query without a view as the detail view at its default width', () => {
    const request = decodeQuery(
      UrlParams.fromInput({
        version: PREVIEW_VERSION,
      }),
    );

    assert.deepStrictEqual(
      Result.getSuccess(request),
      Option.some({
        version: PREVIEW_VERSION,
        view: 'detail',
      }),
    );
  });

  it('gives each view and width its own cache key', () => {
    const keys = Array.flatMap(PreviewViewSchema.literals, (view) => {
      return Array.getSomes(
        Array.map(offeredWidths(view), (width) => {
          return Option.map(
            Result.getSuccess(
              requirePreviewSpec({
                version: PREVIEW_VERSION,
                view,
                width,
              }),
            ),
            Struct.get('key'),
          );
        }),
      );
    });

    assert.lengthOf(Array.dedupe(keys), DETAIL_PREVIEW_WIDTHS.length + TILE_PREVIEW_WIDTHS.length);
  });

  it.each(
    Tuple.make(
      {
        view: 'detail',
        width: 960,
      },
      {
        view: 'tile',
        width: 640,
      },
    ),
  )('serves the $view view at $width pixels when no width is given', ({ view, width }) => {
    assert.deepStrictEqual(
      servedWidth({
        version: PREVIEW_VERSION,
        view,
      }),
      Option.some(width),
    );
  });

  it('ignores parameters the request does not name, bracketed or not', () => {
    const request = decodeQuery(queryParams(`view[]=tile&width=320&version=${PREVIEW_VERSION}`));

    assert.deepStrictEqual(
      Result.getSuccess(request),
      Option.some<PreviewRequest>({
        version: PREVIEW_VERSION,
        view: 'detail',
        width: 320,
      }),
    );
  });

  it.each([
    {
      query: `width=&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=%20&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=%20320&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=0x1E0&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=1e3&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=-480&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=480.0&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=NaN&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=320px&version=${PREVIEW_VERSION}`,
    },
    {
      query: `width=320&width=480&version=${PREVIEW_VERSION}`,
    },
    {
      query: `view=untrusted&version=${PREVIEW_VERSION}`,
    },
    {
      query: 'width=320',
    },
    {
      query: 'width=320&version=v0',
    },
  ])('rejects the query $query', ({ query }) => {
    const request = decodeQuery(queryParams(query));

    assert.isTrue(Result.isFailure(request));
  });
});
