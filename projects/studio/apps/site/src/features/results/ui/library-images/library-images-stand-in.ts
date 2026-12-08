import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Array, DateTime, Option } from 'effect';

import { ListingPageSchema, type SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import { standInIdsAt } from '#src/shared/model/stand-in-ids.ts';

/**
 * How many stand-in images the library draws while its page loads, enough to fill a phone screen.
 */
const STAND_IN_IMAGES = 24;

/**
 * A finished image without a preview, the stand-in for each image while the listing loads: a blank tile.
 */
const standInImage = (index: number): typeof SingleCardSchema.Type => {
  return {
    created: DateTime.makeUnsafe(0),
    ...standInIdsAt(index),
    error: Option.none(),
    input: {
      prompt: '',
    },
    kind: 'single',
    resolution: '1k',
    status: 'Ready',
  };
};

/**
 * The listing the library draws while its query has no result: a page of blank images, held by the type checker to
 * the schema of the page the query answers with.
 */
export const STAND_IN_PAGE = Placeholder.make(ListingPageSchema, {
  generations: Array.makeBy(STAND_IN_IMAGES, standInImage),
  nextCursor: Option.none(),
  previousCursor: Option.none(),
});
