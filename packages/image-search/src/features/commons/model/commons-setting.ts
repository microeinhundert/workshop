import { Array } from 'effect';

import { listParts, matchingEvidence } from '#src/features/commons/model/commons-evidence.ts';
import { metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import type { SnapshotSetting } from '#src/shared/model/setting.ts';

/**
 * Categories that name a place indoors.
 */
const INDOOR = /\b(?:interiors?|indoors?|inside|kitchens?|bedrooms?|living rooms?|bathrooms?|lobbies|hotel rooms?|restaurant interiors?)\b/iu;

/**
 * Categories that name a place outdoors.
 */
const OUTDOOR = /\b(?:exteriors?|outdoors?|streets?|squares?|parks?|gardens?|beach(?:es)?|landscapes?|hiking|cycling|playgrounds?|terraces?|forests?|lakes?|mountains?|fields?|trails?|rivers?)\b/iu;

/**
 * The categories of a file, each as its own text.
 */
const categoriesOf = (info: CommonsImageInfo) => {
  return Array.flatMap(Array.fromOption(metadataText(info, 'Categories')), listParts);
};

/**
 * What a file's categories say of where its photograph was taken: indoors or outdoors when they name only one, and
 * unknown when they name none or both, with the categories that name a place as its reasons.
 */
export const commonsSetting = (info: CommonsImageInfo): SnapshotSetting => {
  const categories = categoriesOf(info);
  const indoor = matchingEvidence('Category', categories, INDOOR);
  const outdoor = matchingEvidence('Category', categories, OUTDOOR);

  if (Array.isReadonlyArrayNonEmpty(indoor) && Array.isReadonlyArrayEmpty(outdoor)) {
    return {
      reasons: indoor,
      status: 'indoor',
    };
  }

  if (Array.isReadonlyArrayNonEmpty(outdoor) && Array.isReadonlyArrayEmpty(indoor)) {
    return {
      reasons: outdoor,
      status: 'outdoor',
    };
  }

  return {
    reasons: [...indoor, ...outdoor],
    status: 'unknown',
  };
};
