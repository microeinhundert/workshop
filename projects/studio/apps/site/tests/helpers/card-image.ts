import { Option } from 'effect';

import { cardImageIn } from '#src/features/results/model/viewer-image.ts';

/**
 * The image a library card shows, its day told in UTC.
 */
export const cardImage = cardImageIn(Option.none());
