import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { problemsOf } from '#src/features/collections/model/written-fields.ts';

describe('The word of the owner', () => {
  it.effect.each([
    {
      fields: {
        group: 'now',
        order: 1,
        status: 'open',
        title: 'Taste the bread',
      },
      isNew: true,
      isOwnerSaid: false,
      name: 'a new one is open',
      says: [],
    },
    {
      fields: {
        group: 'now',
        order: 1,
        status: 'done',
        title: 'Taste the bread',
      },
      isNew: true,
      isOwnerSaid: false,
      name: 'a new one is done already',
      says: ['Only the owner says'],
    },
    {
      fields: {
        status: 'done',
      },
      isNew: false,
      isOwnerSaid: false,
      name: 'a session takes it for done',
      says: ['Only the owner says'],
    },
    {
      fields: {
        status: 'open',
      },
      isNew: false,
      isOwnerSaid: false,
      name: 'a session opens again what the owner did',
      says: ['Only the owner says'],
    },
    {
      fields: {
        changedAt: '2026-04-15T12:00:00Z',
        status: 'done',
      },
      isNew: false,
      isOwnerSaid: true,
      name: 'the owner said that it is done',
      says: [],
    },
  ])('keeps the word of the owner on a task where $name', ({ fields, isNew, isOwnerSaid, says }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsOf({
        collection: 'tasks',
        fields,
        isNew,
        isOwnerSaid,
      });

      assert.strictEqual(problems.length, says.length);

      Array.forEach(says, (part) => {
        assert.include(Array.join(problems, '\n'), part);
      });
    });
  });

  it.effect('is never taken for a tick or an objection, whoever is said to have said so', () => {
    return Effect.gen(function* () {
      const ticked = yield* problemsOf({
        collection: 'merges',
        fields: {
          ticked: true,
        },
        isNew: false,
        isOwnerSaid: true,
      });

      const objected = yield* problemsOf({
        collection: 'decisions',
        fields: {
          objected: true,
        },
        isNew: false,
        isOwnerSaid: true,
      });

      assert.deepStrictEqual(ticked, ['Only the owner writes: ticked']);
      assert.deepStrictEqual(objected, ['Only the owner writes: objected']);
    });
  });
});
