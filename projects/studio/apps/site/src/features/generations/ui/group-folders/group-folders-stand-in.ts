import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Array, DateTime, Option } from 'effect';

import { type GroupCardSchema, ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { standInIdsAt } from '#src/shared/model/stand-in-ids.ts';

/**
 * A group card of typical size, the stand-in for each group while the listing loads.
 */
const standInGroup = (index: number): typeof GroupCardSchema.Type => {
  return {
    count: 4,
    counts: {
      active: 0,
      deleted: 0,
      failed: 0,
      ready: 4,
      unknown: 0,
    },
    coverRequestId: Option.none(),
    created: DateTime.makeUnsafe(0),
    ...standInIdsAt(index),
    input: {
      prompt: 'A person composed from a portrait and an outfit',
    },
    kind: 'group',
    resolution: '1k',
    status: 'Ready',
    viewUrl: '',
  };
};

/**
 * The listing the groups page draws while its query has no result: a page of three typical groups, held by the type
 * checker to the schema of the page the query answers with.
 */
export const STAND_IN_PAGE = Placeholder.make(ListingPageSchema, {
  generations: Array.makeBy(3, standInGroup),
  nextCursor: Option.none(),
  previousCursor: Option.none(),
});
