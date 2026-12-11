import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { classifyIssue, entryOf, entryOrder } from '#src/features/queue/lib/queue-classification.ts';
import { issueOf } from '#tests/helpers/issue-records.ts';

/**
 * The list of an issue by the owner `owner`.
 */
const listOf = (facts: Parameters<typeof issueOf>[0]) => {
  return classifyIssue(issueOf(facts), 'owner');
};

describe('The classification of the queue', () => {
  describe('an issue', () => {
    it('is put with what waits for the owner first, whatever else it carries', () => {
      assert.strictEqual(
        listOf({
          labels: ['ready-for-human', 'in-progress', 'ready-for-agent'],
          number: 1,
        }),
        'waitingForOwner',
      );
      assert.strictEqual(
        listOf({
          labels: ['needs-info', 'ready-for-agent'],
          number: 2,
        }),
        'waitingForOwner',
      );
    });

    it('is in progress before it is ready', () => {
      assert.strictEqual(
        listOf({
          labels: ['in-progress', 'ready-for-agent'],
          number: 3,
        }),
        'inProgress',
      );
      assert.strictEqual(
        listOf({
          labels: ['ready-for-agent'],
          number: 4,
        }),
        'ready',
      );
    });

    it('is untriaged where the owner filed it by hand, or it needs triage', () => {
      assert.strictEqual(
        listOf({
          number: 5,
        }),
        'untriaged',
      );
      assert.strictEqual(
        listOf({
          app: null,
          number: 6,
        }),
        'untriaged',
      );
      assert.strictEqual(
        listOf({
          labels: ['needs-triage'],
          login: 'agent',
          number: 7,
        }),
        'untriaged',
      );
      assert.strictEqual(
        listOf({
          app: 'claude',
          labels: ['needs-triage'],
          number: 8,
        }),
        'untriaged',
      );
    });

    it('is left out where an agent filed it without need of triage, it is wontfix, or the owner kept it', () => {
      assert.strictEqual(
        listOf({
          app: 'claude',
          number: 9,
        }),
        'left',
      );
      assert.strictEqual(
        listOf({
          login: 'somebody',
          number: 10,
        }),
        'left',
      );
      assert.strictEqual(
        listOf({
          labels: ['wontfix'],
          number: 11,
        }),
        'left',
      );
      assert.strictEqual(
        listOf({
          assignees: ['owner'],
          number: 12,
        }),
        'left',
      );
      assert.strictEqual(
        listOf({
          assignees: ['somebody'],
          number: 13,
        }),
        'untriaged',
      );
    });
  });

  describe('the entry of an issue', () => {
    it('tells the labels, whether the owner filed it by hand and whether it has priority', () => {
      assert.deepStrictEqual(
        entryOf(
          issueOf({
            labels: ['priority', 'bug'],
            number: 14,
          }),
          'owner',
        ),
        {
          byOwner: true,
          labels: ['priority', 'bug'],
          number: 14,
          priority: true,
          title: 'Issue 14',
        },
      );
      assert.isFalse(
        entryOf(
          issueOf({
            app: 'claude',
            number: 15,
          }),
          'owner',
        ).byOwner,
      );
    });

    it('is ordered by priority, then the owner’s hand-filed issues, then the number', () => {
      const entries = Array.map(
        [
          { app: 'claude', number: 1 },
          { number: 5 },
          {
            app: 'claude',
            labels: ['priority'],
            number: 9,
          },
          {
            labels: ['priority'],
            number: 7,
          },
          { number: 3 },
          { app: 'claude', number: 2 },
        ],
        (facts) => {
          return entryOf(issueOf(facts), 'owner');
        },
      );

      const numbers = Array.map(Array.sort(entries, entryOrder), (entry) => {
        return entry.number;
      });

      assert.deepStrictEqual(numbers, [7, 9, 3, 5, 1, 2]);
    });
  });
});
