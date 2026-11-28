import { groupCard } from '#tests/helpers/listing-cards.ts';

/**
 * A ready group of four images with a cover.
 */
export const COVERED = {
  ...groupCard('covered'),
  imageUrl: '/image/draft/covered-1',
};
