import { Array, pipe, String } from 'effect';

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
  return pipe(
    metadataText(info, 'Categories'),
    Array.fromOption,
    Array.flatMap(String.split('|')),
    Array.flatMap((part) => {
      const category = String.trim(part);

      if (String.isNonEmpty(category)) {
        return [category];
      }

      return [];
    }),
  );
};

/**
 * The categories that fit a pattern, as evidence strings.
 */
const evidenceOf = (categories: readonly string[], pattern: RegExp) => {
  return Array.flatMap(categories, (category) => {
    if (pattern.test(category)) {
      return [`Category: ${category}`];
    }

    return [];
  });
};

/**
 * What a file's categories say of where its photograph was taken: indoors or outdoors when they name only one, and
 * unknown when they name none or both, with the categories that name a place as its reasons.
 */
export const commonsSetting = (info: CommonsImageInfo): SnapshotSetting => {
  const categories = categoriesOf(info);
  const indoor = evidenceOf(categories, INDOOR);
  const outdoor = evidenceOf(categories, OUTDOOR);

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
