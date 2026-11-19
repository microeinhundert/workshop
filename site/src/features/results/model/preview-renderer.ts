import { Context } from 'effect';

import type { PreviewSpec } from '@/features/results/model/preview-policy';
import type { Dimensions, ImageBytes } from '@/shared/model/images';
import type { Operation } from '@/shared/model/operation';
import type { RangeImageSource } from '@/shared/model/stored-asset';

export interface PreviewRenderer {
  readonly inspect: (source: RangeImageSource) => Operation<Dimensions>;
  readonly render: (source: RangeImageSource, spec: PreviewSpec) => Operation<ImageBytes>;
}

export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()('flux-person-compose-studio/features/results/model/preview-renderer/PreviewImages') {}
