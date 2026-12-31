import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema, MergeFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option, Schema, String, Struct } from 'effect';

import { mergeGroups } from '#src/features/merges/model/merge-groups.ts';
import { mergeTick } from '#src/features/merges/model/merge-tick.ts';
import type { Merge } from '#src/features/merges/model/merge.ts';

/**
 * Reads a stored merge.
 */
const readMerge = (id: string, stored: Schema.JsonObject): Merge => {
  return {
    ...Option.getOrThrow(Schema.decodeOption(MergeFieldsSchema)(stored)),
    id: DocumentIdSchema.make(id),
  };
};

/**
 * The IDs of merges, as they are stored.
 */
const idsOf = (merges: readonly Merge[]) => {
  return Array.map(merges, ({ id }): string => {
    return id;
  });
};

/**
 * The time a change is saved at.
 */
const SAVED_AT = '2026-04-15T09:30:00.000Z';

describe('A merge', () => {
  it.each([{ stored: 34 }, { stored: '34' }])('leads to its pull request, stored as $stored', ({ stored }) => {
    const { pullRequest } = readMerge('basket', {
      pullRequest: stored,
    });

    assert.deepStrictEqual(Option.map(pullRequest, Struct.get('number')), Option.some(34));
    assert.isTrue(
      Option.exists(pullRequest, ({ url }) => {
        return String.endsWith(url, '/pull/34');
      }),
    );
  });

  it.each([
    { stored: 0 },
    { stored: '0' },
    { stored: 3.5 },
    {
      stored: -3,
    },
    { stored: '../34' },
    { stored: null },
  ])('has no pull request where $stored is stored', ({ stored }) => {
    const { pullRequest } = readMerge('basket', {
      pullRequest: stored,
    });

    assert.deepStrictEqual(pullRequest, Option.none());
  });

  it('stands with those that are ready, that come later or that publish, each group in its order', () => {
    const groups = mergeGroups([
      readMerge('second', {
        order: 2,
        state: 'ready',
      }),
      readMerge('release', {
        kind: 'release',
        order: 1,
        state: 'ready',
      }),
      readMerge('later', {
        order: 4,
        state: 'waiting',
      }),
      readMerge('sooner', {
        order: 3,
      }),
      readMerge('first', {
        order: 1,
        state: 'ready',
      }),
    ]);

    assert.deepStrictEqual(idsOf(groups.ready), ['first', 'second']);
    assert.deepStrictEqual(idsOf(groups.later), ['sooner', 'later']);
    assert.deepStrictEqual(idsOf(groups.releases), ['release']);
  });

  it.each([
    {
      answer: 'Merged: The basket',
      now: true,
      stored: {},
    },
    {
      answer: 'Open again: The basket',
      now: false,
      stored: {
        ticked: true,
      },
    },
  ])('is stored as ticked: $now, and the undo stores the opposite', ({ answer, now, stored }) => {
    const change = mergeTick(
      readMerge('basket', {
        ...stored,
        title: 'The basket',
      }),
    );

    assert.strictEqual(change.collection, 'merges');
    assert.strictEqual(change.id, 'basket');
    assert.deepStrictEqual(change.answer, Option.some(answer));
    assert.deepStrictEqual(change.fieldsAt(SAVED_AT), {
      changedAt: SAVED_AT,
      ticked: now,
    });
    assert.deepStrictEqual(
      Option.map(change.undo, ({ fieldsAt }) => {
        return fieldsAt(SAVED_AT);
      }),
      Option.some({
        changedAt: SAVED_AT,
        ticked: !now,
      }),
    );
  });
});
