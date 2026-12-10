import { Array } from 'effect';

import { matchingEvidence } from '#src/shared/lib/evidence-texts.ts';
import type { SnapshotSetting } from '#src/shared/model/setting.ts';

/**
 * Names that put a place indoors.
 */
const INDOOR = /\b(?:interiors?|indoors?|inside|kitchens?|bedrooms?|living rooms?|bathrooms?|lobbies|hotel rooms?|restaurant interiors?)\b/iu;

/**
 * Names that put a place outdoors.
 */
const OUTDOOR = /\b(?:exteriors?|outdoors?|streets?|squares?|parks?|gardens?|beach(?:es)?|landscapes?|hiking|cycling|playgrounds?|terraces?|forests?|lakes?|mountains?|fields?|trails?|rivers?)\b/iu;

/**
 * What names of a photograph (its categories or tags, which only infer) say of where it was taken: indoors or outdoors
 * when they name only one, and unknown when they name none or both, with the names that put a place as its reasons,
 * each under the label of what kind of name it is.
 */
export const settingFromNames = (label: string, names: readonly string[]): SnapshotSetting => {
  const indoor = matchingEvidence(label, names, INDOOR);
  const outdoor = matchingEvidence(label, names, OUTDOOR);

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
