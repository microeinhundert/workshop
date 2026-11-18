import { Context } from 'effect';

import type { PreviewSpec } from '@/features/results/model/preview-policy';
import type { Operation, RangeImageSource } from '@/shared/model/ports';
import type { Dimensions, ImageBytes } from '@/shared/model/schemas';

export interface PreviewRenderer {
  readonly inspect: (source: RangeImageSource) => Operation<Dimensions>;
  readonly render: (source: RangeImageSource, spec: PreviewSpec) => Operation<ImageBytes>;
}

export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()('flux-person-compose-studio/features/results/model/ports/PreviewImages') {}
