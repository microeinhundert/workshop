import { Context } from 'effect';

import type { PreviewSpec } from '@/features/results/model/preview-policy';
import type { Operation, RangeImageSource } from '@/shared/model/ports';
import type { Dimensions, ImageBytes } from '@/shared/model/schemas';

export interface PreviewRenderer {
  inspect: (source: RangeImageSource) => Operation<Dimensions>;
  render: (source: RangeImageSource, spec: PreviewSpec) => Operation<ImageBytes>;
}

export class PreviewImages extends Context.Service<PreviewImages, PreviewRenderer>()('Studio/PreviewImages') {}
