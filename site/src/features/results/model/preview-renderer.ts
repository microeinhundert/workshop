import { Context } from 'effect';

import type { PreviewSpec } from '@/features/results/model/preview-policy';
import type { Dimensions, ImageBytes } from '@/shared/model/images';
import type { Operation } from '@/shared/model/operation';
import type { RangeImageSource } from '@/shared/model/stored-asset';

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
export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()('flux-person-compose-studio/features/results/model/preview-renderer/PreviewImages') {}
