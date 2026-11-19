import { describe, it } from '@effect/vitest';
import { Array, DateTime, Option, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { generationRef } from '#tests/helpers/addresses.ts';
import { Generation } from '@/features/generations/model/generation';
import { GenerationGroup } from '@/features/generations/model/generation-group';
import { GenerationStatusSchema } from '@/features/generations/model/generation-status';

/**
 * When the group and its members were created.
 */
const CREATED = DateTime.makeUnsafe('2026-01-01T00:00:00.000Z');

/**
 * The group under test.
 */
const GROUP = generationRef('draft', 'group');

/**
 * The submitted status of each member of a group, or `null` for a member not submitted yet.
 */
const MemberStatuses = Schema.Array(Schema.NullOr(GenerationStatusSchema)).check(Schema.isMinLength(1), Schema.isMaxLength(12));

/**
 * The request ID of a group's member at a position.
 */
const memberId = (index: number) => {
  return `bgi_${index}`;
};

/**
 * A group of members, queued or submitted with the given statuses, and the members' loaded generations.
 */
const groupOf = (statuses: typeof MemberStatuses.Type) => {
  const members = Array.map(statuses, (_status, index) => {
    return generationRef('draft', memberId(index)).requestId;
  });

  const jobs = Array.map(statuses, (status, index) => {
    return Option.map(Option.fromNullOr(status), (submitted) => {
      return Generation.make({ created: CREATED, draft_id: GROUP.draftId, id: generationRef('draft', memberId(index)).requestId, resolution: '2k', status: submitted });
    });
  });

  return { group: GenerationGroup.make({ created: CREATED, draft_id: GROUP.draftId, id: GROUP.requestId, members, status: 'Queued' }), jobs };
};

/**
 * The summary of a group whose members have the given statuses.
 */
const summaryOf = (statuses: typeof MemberStatuses.Type) => {
  const { group, jobs } = groupOf(statuses);

  return group.summary(jobs);
};

describe('Group summaries', () => {
  it.prop('counts every member exactly once', { statuses: MemberStatuses }, ({ statuses }) => {
    const { counts } = summaryOf(statuses);

    return counts.active + counts.deleted + counts.failed + counts.queued + counts.ready + counts.unknown === statuses.length;
  });

  it.prop('covers the group with its first ready member', { statuses: MemberStatuses }, ({ statuses }) => {
    const firstReady = Array.findFirstIndex(statuses, (status) => {
      return status === 'Ready';
    });

    return summaryOf(statuses).cover_request_id === Option.getOrNull(Option.map(firstReady, memberId));
  });

  it.prop('reports a group with a generating member as generating', { statuses: MemberStatuses }, ({ statuses }) => {
    return summaryOf(['Generating', ...statuses]).status === 'Generating';
  });

  it.each([
    ['Queued', [null, 'Unknown', 'Ready']],
    ['Needs attention', ['Submitting', 'Failed', 'Ready']],
    ['Partial', ['Failed', 'Ready', 'Deleted']],
    ['Failed', ['Content Moderated', 'Deleted']],
    ['Ready', ['Ready', 'Deleted']],
    ['Empty', ['Deleted']],
  ] as const)('reports a group as %s', (status, statuses) => {
    expect(summaryOf(statuses).status).toBe(status);
  });
});
