import { Context, type Option } from 'effect';

import type { PreviewSpec } from '#src/features/results/model/preview-spec.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { RangeImageSource } from '#src/shared/model/stored-asset.ts';

/**
 * Port that reads a stored result's dimensions and renders a resized preview of it. A render asks `isNeeded` once it
 * holds the codec permit, before it reads the original, and renders nothing when another request has cached the preview
 * already. The original is an operation that reads all its bytes, run only once the permit is held, so nothing touches
 * storage before.
 */
export interface PreviewRenderer {
  readonly inspect: (source: RangeImageSource) => Operation<Dimensions>;
  readonly render: (original: Operation<Uint8Array>, spec: PreviewSpec, isNeeded: Operation<boolean>) => Operation<Option.Option<ImageBytes>>;
}

/**
 * The preview renderer service the result use cases depend on.
 */
export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()('@microeinhundert/studio-site/features/results/model/preview-renderer/PreviewImages') {}
