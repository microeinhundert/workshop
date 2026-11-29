import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, Result, Schema, SchemaTransformation } from 'effect';

import { DETAIL_PREVIEW_WIDTH, DETAIL_PREVIEW_WIDTHS, PREVIEW_VERSION, TILE_PREVIEW_WIDTH, TILE_PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';
import { type PreviewKey, PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The views a preview is rendered for.
 */
export const PreviewViewSchema = Schema.Literals(['detail', 'tile']);

/**
 * A view a preview is rendered for.
 */
type PreviewView = typeof PreviewViewSchema.Type;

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
 * The supported widths, default width and JPEG quality of one preview view.
 */
interface ViewPolicy {
  readonly defaultWidth: number;
  readonly quality: number;
  readonly widths: readonly number[];
}

/**
 * Supported widths, default width and JPEG quality of each preview view.
 */
const VIEW_POLICIES = LookupTable.make({
  detail: {
    defaultWidth: DETAIL_PREVIEW_WIDTH,
    quality: 84,
    widths: DETAIL_PREVIEW_WIDTHS,
  },
  tile: {
    defaultWidth: TILE_PREVIEW_WIDTH,
    quality: 78,
    widths: TILE_PREVIEW_WIDTHS,
  },
} satisfies { readonly [Key in PreviewView]: ViewPolicy });

/**
 * Validates a preview request against the widths its view supports, using the view's default width when it names
 * none.
 */
export const requirePreviewSpec = ({ view, width = LookupTable.get(VIEW_POLICIES, view).defaultWidth }: PreviewRequest): Result.Result<PreviewSpec, ValidationError> => {
  const policy = LookupTable.get(VIEW_POLICIES, view);

  if (!Array.contains(policy.widths, width)) {
    return Result.fail(
      ValidationError.make({
        message: 'Unsupported preview width',
      }),
    );
  }

  return Result.succeed({
    key: PreviewKeySchema.make(`${PREVIEW_VERSION}/${view}-${width}`),
    quality: policy.quality,
    view,
    width,
  });
};
