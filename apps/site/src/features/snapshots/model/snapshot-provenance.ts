import { licenceObligations } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { SnapshotDownloadVariant } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { snapshotManifest } from '@microeinhundert/studio-image-search/shared/model/snapshot-manifest.ts';
import { Predicate } from 'effect';

import type { SceneProvenance } from '#src/shared/model/scene-provenance.ts';

/**
 * Where a scene attached from this photograph comes from, as its attribution manifest states it (the credit line, the
 * creator when the provider states one, the licence and the page), checked on the given day, for the file the variant
 * names, with whether its licence asks for adaptations to be shared alike, which a composite of the photograph is.
 */
export const snapshotProvenance = (detail: SnapshotDetail, checkedOn: string, variant: SnapshotDownloadVariant): SceneProvenance => {
  const { attribution, creator, licence, provider, sourceUrl } = snapshotManifest(detail, variant, checkedOn);

  const provenance = {
    attribution,
    checkedOn,
    licence,
    provider,
    shareAlike: licenceObligations(licence.kind).shareAlike,
    snapshotId: detail.id,
    sourceUrl,
    variant,
  };

  if (Predicate.isUndefined(creator)) {
    return provenance;
  }

  return {
    ...provenance,
    creator,
  };
};
