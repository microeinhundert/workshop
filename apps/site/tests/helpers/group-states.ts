import { DateTime, Option } from 'effect';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';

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
    queued: 0,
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
    coverRequestId: Option.some('job-1'),
    created: DateTime.makeUnsafe('2026-03-04T10:00:00.000Z'),
    draftId: IdentifierSchema.make('draft'),
    input: {
      prompt: 'A person in the scene',
    },
    items: [],
    kind: 'bulk',
    polling: {
      continuePolling: false,
    },
    promptDetails: {
      source: 'submitted',
      text: 'A person in the scene',
    },
    requestId: IdentifierSchema.make('group'),
    resolution: '2k',
    status: 'Ready',
    submissionRemaining: false,
    viewUrl: '/groups/group',
    ...changes,
  };
};
