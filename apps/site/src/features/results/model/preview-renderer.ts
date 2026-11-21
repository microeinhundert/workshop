import type { Dimensions, ImageBytes } from '@studio/shared/model/images.ts';
import type { Operation } from '@studio/shared/model/operation.ts';
import type { RangeImageSource } from '@studio/shared/model/stored-asset.ts';
import { Context } from 'effect';

import type { PreviewSpec } from '#src/features/results/model/preview-spec.ts';

/**
 * Port that reads a stored result's dimensions and renders a resized preview of it.
 */
export interface PreviewRenderer {
  readonly inspect: (source: RangeImageSource) => Operation<Dimensions>;
  readonly render: (source: RangeImageSource, spec: PreviewSpec) => Operation<ImageBytes>;
}

/**
 * The preview renderer service the result use cases depend on.
 */
export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()('@studio/site/features/results/model/preview-renderer/PreviewImages') {}
