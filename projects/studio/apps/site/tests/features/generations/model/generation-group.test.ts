import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Equal, Function, Option, Schema, Tuple } from 'effect';

import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { ListedMember } from '#src/features/generations/model/listed-member.ts';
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
 * The status of each member of a group, in joining order.
 */
const MemberStatuses = Schema.Array(GenerationStatusSchema).check(Schema.isMaxLength(12));

/**
 * The request ID of a group's member at a position.
 */
const memberId = (index: number) => {
  return `member-${index}`;
};

/**
 * A group and its members in joining order, with the given statuses.
 */
const groupOf = (statuses: typeof MemberStatuses.Type) => {
  const members = Array.map(statuses, (status, index) => {
    return ListedMember.make({
      ...generationRef('draft', memberId(index)),
      created: CREATED,
      groupId: GROUP.requestId,
      origin: 'bulk',
      resolution: '2k',
      status,
    });
  });

  return {
    group: GenerationGroup.make({
      ...GROUP,
      created: CREATED,
      resolution: '2k',
      status: 'Empty',
    }),
    members,
  };
};

/**
 * The summary of a group whose members have the given statuses.
 */
const summaryOf = (statuses: typeof MemberStatuses.Type) => {
  const { group, members } = groupOf(statuses);

  return group.summaryOf(members);
};

describe('Generation group', () => {
  describe('Group summaries', () => {
    it.prop(
      'counts every member exactly once',
      {
        statuses: MemberStatuses,
      },
      ({ statuses }) => {
        const { counts } = summaryOf(statuses);

        return counts.active + counts.deleted + counts.failed + counts.ready + counts.unknown === statuses.length;
      },
    );

    it.prop(
      'counts as many images as the group has members',
      {
        statuses: MemberStatuses,
      },
      ({ statuses }) => {
        return summaryOf(statuses).count === statuses.length;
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

    it.each(
      Tuple.make(
        {
          status: 'Needs attention',
          statuses: ['Unknown', 'Failed', 'Ready'],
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
        {
          status: 'Empty',
          statuses: [],
        },
      ),
    )('reports a group as $status', ({ status, statuses }) => {
      const summary = summaryOf(statuses);

      assert.strictEqual(summary.status, status);
    });
  });

  describe('Group polling guidance', () => {
    it('asks a client to check a group with an active member again after the check interval', () => {
      const { group, members } = groupOf(['Generating', 'Ready']);

      assert.deepStrictEqual(group.detail(members).polling, {
        continuePolling: true,
        retryAfterSeconds: 2,
      });
    });

    it('gives a client no retry delay for a group it should stop checking', () => {
      const { group, members } = groupOf(['Ready', 'Failed']);

      assert.deepStrictEqual(group.detail(members).polling, {
        continuePolling: false,
      });
    });
  });

  describe('Group members', () => {
    it('lists members in joining order with their positions and how they joined', () => {
      const { group, members } = groupOf(['Ready', 'Generating']);

      const items = group.items(members);

      assert.deepStrictEqual(
        Array.map(items, (item) => {
          return `${item.index}. ${item.requestId} (${Option.getOrElse(Option.fromUndefinedOr(item.origin), Function.constant('alone'))})`;
        }),
        [`1. ${memberId(0)} (bulk)`, `2. ${memberId(1)} (bulk)`],
      );
    });

    it('projects the size of the group as members join', () => {
      const { group, members } = groupOf(['Ready']);
      const { members: grown } = groupOf(['Ready', 'Generating', 'Ready']);

      const observed = group.observe(members).observe(grown);

      assert.strictEqual(observed.projection?.count, 3);
    });
  });
});
