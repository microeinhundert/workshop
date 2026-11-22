import { DateTime, Option } from 'effect';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

/**
 * Counts of a group where every member is accounted for by the given counts.
 */
export const counts = (changes: Partial<GroupState['counts']>): GroupState['counts'] => {
  return {
    active: 0,
    deleted: 0,
    failed: 0,
    ready: 0,
    unknown: 0,
    ...changes,
  };
};

/**
 * A settled four-image group with the given changes to its counts and progress.
 */
export const group = (changes: Partial<GroupState> = {}): GroupState => {
  return {
    count: 4,
    counts: counts({
      ready: 4,
    }),
    coverRequestId: Option.some(RequestIdSchema.make('job-1')),
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: DraftIdSchema.make('draft'),
    input: {
      prompt: 'A person in the scene',
    },
    items: [],
    kind: 'group',
    polling: {
      continuePolling: false,
    },
    promptDetails: {
      source: 'submitted',
      text: 'A person in the scene',
    },
    requestId: RequestIdSchema.make('group'),
    resolution: '2k',
    status: 'Ready',
    viewUrl: '/groups/group',
    ...changes,
  };
};
