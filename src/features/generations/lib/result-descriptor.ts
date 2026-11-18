import type { Generation } from '@/features/generations/model/generation';
import { textOr } from '@/shared/lib/text';
import type { AssetMetadata } from '@/shared/model/ports';

/**
 * Describes a ready generation and its stored image, the response shape clients use to fetch the result.
 */
export const resultDescriptor = (generation: Generation, asset: AssetMetadata) => {
  return {
    draft_id: generation.ref.draftId,
    id: generation.ref.requestId,
    resolution: generation.resolution,
    result: {
      available: true,
      fetch_url: textOr(generation.result_source_url, null),
      mime: asset.mime,
      size_bytes: asset.size,
    },
    status: 'Ready' as const,
  };
};
