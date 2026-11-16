export function resultDescriptor(generation, asset) {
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
