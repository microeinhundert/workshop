import { licenceObligations } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { snapshotManifest } from '@studio/image-search/shared/model/snapshot-manifest.ts';
import { Predicate } from 'effect';

import type { SceneProvenance } from '#src/shared/model/scene-provenance.ts';

/**
 * Where a scene attached from this photograph comes from, as its attribution manifest states it (the credit line, the
 * creator when the provider states one, the licence and the page), checked on the given day, with whether its licence
 * asks for adaptations to be shared alike, which a composite of the photograph is.
 */
export const snapshotProvenance = (detail: SnapshotDetail, checkedOn: string): SceneProvenance => {
  const { attribution, creator, licence, provider, sourceUrl } = snapshotManifest(detail, 'original', checkedOn);

  const provenance = {
    attribution,
    checkedOn,
    licence,
    provider,
    shareAlike: licenceObligations(licence.kind).shareAlike,
    snapshotId: detail.id,
    sourceUrl,
  };

  if (Predicate.isUndefined(creator)) {
    return provenance;
  }

  return {
    ...provenance,
    creator,
  };
};
