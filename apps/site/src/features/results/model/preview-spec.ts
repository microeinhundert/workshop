import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, Result, Schema, SchemaTransformation } from 'effect';

import { PREVIEW_VERSION, PREVIEW_VIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';
import { type PreviewKey, PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import { type PreviewView, PreviewViewSchema } from '#src/shared/model/preview-view.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * A width in pixels as a query names it: decimal digits only, so an empty, signed, hexadecimal, exponent or padded
 * value is not a width.
 */
const PixelWidthFromDigits = Schema.String.check(Schema.isPattern(/^[0-9]+$/u)).pipe(Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString));

/**
 * A preview request as its query names it: the current preview version, which lets browsers keep a preview for good,
 * the view, `detail` unless named, and the width in pixels, the view's default unless named.
 */
export const PreviewRequestSchema = Schema.Struct({
  version: Schema.Literal(PREVIEW_VERSION),
  view: PreviewViewSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('detail'))),
  width: Schema.optionalKey(PixelWidthFromDigits),
});

/**
 * A preview request: its version, its view and, if named, its width.
 */
export type PreviewRequest = typeof PreviewRequestSchema.Type;

/**
 * A resolved preview to render or serve: its view, width, JPEG quality and the storage key it is cached under.
 */
export interface PreviewSpec {
  readonly key: PreviewKey;
  readonly quality: number;
  readonly view: PreviewView;
  readonly width: number;
}

/**
 * JPEG quality of each preview view.
 */
const VIEW_QUALITIES = LookupTable.make<PreviewView, number>({
  detail: 84,
  tile: 78,
});

/**
 * Validates a preview request against the widths its view supports, using the view's default width when it names
 * none.
 */
export const requirePreviewSpec = ({ view, width = LookupTable.get(PREVIEW_VIEW_WIDTHS, view).defaultWidth }: PreviewRequest): Result.Result<PreviewSpec, ValidationError> => {
  if (!Array.contains(LookupTable.get(PREVIEW_VIEW_WIDTHS, view).widths, width)) {
    return Result.fail(
      ValidationError.make({
        message: 'Unsupported preview width',
      }),
    );
  }

  return Result.succeed({
    key: PreviewKeySchema.make(`${PREVIEW_VERSION}/${view}-${width}`),
    quality: LookupTable.get(VIEW_QUALITIES, view),
    view,
    width,
  });
};
