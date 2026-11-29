import { Placeholder } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Array, DateTime, Option } from 'effect';

import { type GroupItemSchema, GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * How many images the stand-in group holds: as many as a group's cover lays out.
 */
const STAND_IN_IMAGES = 4;

/**
 * A ready image without a preview, the stand-in for each image of the group while it loads: a blank tile.
 */
const standInImage = (index: number): typeof GroupItemSchema.Type => {
  return {
    draftId: DraftIdSchema.make('stand-in'),
    error: Option.none(),
    index: index + 1,
    requestId: RequestIdSchema.make(`stand-in-${index}`),
    status: 'Ready',
  };
};

/**
 * The group the page draws while it loads: a settled group of four ready images without previews, which draw as blank
 * tiles in the grid and give the hero its cover's height, with a prompt of typical length, held by the type checker
 * to the schema the group's query answers with.
 */
export const STAND_IN_GROUP = Placeholder.make(GroupStateSchema, {
  count: STAND_IN_IMAGES,
  counts: {
    active: 0,
    deleted: 0,
    failed: 0,
    ready: STAND_IN_IMAGES,
    unknown: 0,
  },
  coverRequestId: Option.none(),
  created: DateTime.makeUnsafe(0),
  draftId: DraftIdSchema.make('stand-in'),
  input: {
    prompt: 'A person composed from a portrait and an outfit',
  },
  items: Array.makeBy(STAND_IN_IMAGES, standInImage),
  kind: 'group',
  polling: {
    continuePolling: false,
  },
  promptDetails: {
    source: 'submitted',
    text: 'A person composed from a portrait and an outfit, standing in the scene of the reference photo',
  },
  requestId: RequestIdSchema.make('stand-in'),
  resolution: '1k',
  status: 'Ready',
  viewUrl: '',
});
