import { Placeholder } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { DateTime, Option } from 'effect';

import { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The group the page draws while it loads: a settled group of four ready images with a prompt of typical length,
 * none of them listed yet, held by the type checker to the schema the group's query answers with.
 */
export const STAND_IN_GROUP = Placeholder.make(GroupStateSchema, {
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
  draftId: DraftIdSchema.make('stand-in'),
  input: {
    prompt: 'A person composed from a portrait and an outfit',
  },
  items: [],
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
