import { Option } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { CLOSED } from '#src/shared/model/confirmation.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The props of the library viewer's images, open at the first of two images, the second of the viewer's, with no
 * repeat and no deletion of the viewer's.
 */
export const VIEWING_FIRST = {
  deletion: CLOSED,
  deletionTarget: Option.none(),
  images: [cardImage(imageCard('newer')), cardImage(imageCard('first'))],
  isPlaceholder: false,
  isWaiting: false,
  open: true,
  repeats: {},
  shown: 1,
};
