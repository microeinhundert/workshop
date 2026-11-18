import type { Generation } from '@/features/generations/model/generation';
import type { AssetMetadata } from '@/shared/model/ports';
export function resultDescriptor(generation: Generation, asset: AssetMetadata) {
  return {
    id: generation.ref.requestId,
    draft_id: generation.ref.draftId,
    status: 'Ready',
    resolution: generation.resolution,
    result: {
      available: true,
      mime: asset.mime,
      size_bytes: asset.size,
      fetch_url: generation.sourceUrl || null,
    },
  };
}
