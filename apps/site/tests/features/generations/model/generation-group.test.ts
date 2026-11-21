import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Equal, Option, Schema } from 'effect';

import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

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
      return Generation.make({
        ...generationRef('draft', memberId(index)),
        created: CREATED,
        resolution: '2k',
        status: submitted,
      });
    });
  });

  return {
    group: GenerationGroup.make({
      ...GROUP,
      created: CREATED,
      members,
      resolution: '2k',
      status: 'Queued',
    }),
    jobs,
  };
};

/**
 * The summary of a group whose members have the given statuses.
 */
const summaryOf = (statuses: typeof MemberStatuses.Type) => {
  const { group, jobs } = groupOf(statuses);

  return group.summary(jobs);
};

describe('Group summaries', () => {
  it.prop(
    'counts every member exactly once',
    {
      statuses: MemberStatuses,
    },
    ({ statuses }) => {
      const { counts } = summaryOf(statuses);

      return counts.active + counts.deleted + counts.failed + counts.queued + counts.ready + counts.unknown === statuses.length;
    },
  );

  it.prop(
    'covers the group with its first ready member',
    {
      statuses: MemberStatuses,
    },
    ({ statuses }) => {
      const firstReady = Array.findFirstIndex(statuses, (status) => {
        return status === 'Ready';
      });

      return Equal.equals(summaryOf(statuses).coverRequestId, Option.map(firstReady, memberId));
    },
  );

  it.prop(
    'reports a group with a generating member as generating',
    {
      statuses: MemberStatuses,
    },
    ({ statuses }) => {
      return summaryOf(['Generating', ...statuses]).status === 'Generating';
    },
  );

  it.each([
    {
      status: 'Queued',
      statuses: [null, 'Unknown', 'Ready'],
    },
    {
      status: 'Needs attention',
      statuses: ['Submitting', 'Failed', 'Ready'],
    },
    {
      status: 'Partial',
      statuses: ['Failed', 'Ready', 'Deleted'],
    },
    {
      status: 'Failed',
      statuses: ['Content Moderated', 'Deleted'],
    },
    {
      status: 'Ready',
      statuses: ['Ready', 'Deleted'],
    },
    {
      status: 'Empty',
      statuses: ['Deleted'],
    },
  ] as const)('reports a group as $status', ({ status, statuses }) => {
    const summary = summaryOf(statuses);

    assert.strictEqual(summary.status, status);
  });
});

describe('Group polling guidance', () => {
  it('asks a client to check a group with an active member again after the check interval', () => {
    const { group, jobs } = groupOf(['Generating', 'Ready']);

    assert.deepStrictEqual(group.detail(jobs).polling, {
      continuePolling: true,
      retryAfterSeconds: 2,
    });
  });

  it('gives a client no retry delay for a group it should stop checking', () => {
    const { group, jobs } = groupOf(['Ready', 'Failed']);

    assert.deepStrictEqual(group.detail(jobs).polling, {
      continuePolling: false,
    });
  });
});
