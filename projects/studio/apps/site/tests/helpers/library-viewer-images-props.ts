import { IDLE } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Option } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The props of the library viewer's images, open at the first of two images, the second of the viewer's, with no
 * repeat and no deletion of the viewer's.
 */
export const VIEWING_FIRST = {
  deletion: Option.none(),
  deletionProgress: IDLE,
  images: [cardImage(imageCard('newer')), cardImage(imageCard('first'))],
  isDeleting: false,
  isPlaceholder: false,
  isWaiting: false,
  open: true,
  repeats: {},
  shown: 1,
};
