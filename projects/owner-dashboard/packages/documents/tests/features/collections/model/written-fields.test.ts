import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { problemsOf } from '#src/features/collections/model/written-fields.ts';

describe('What a session wants to store', () => {
  it.effect('has nothing wrong with it where each field is known and right', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsOf({
        collection: 'merges',
        fields: {
          expected: {
            from: '2026-04-15T12:00:00Z',
            to: '2026-04-15T16:00:00+02:00',
          },
          links: [
            {
              label: 'Issue 12',
              to: 'issues/12',
            },
          ],
          order: 1,
          pullRequest: 34,
          state: 'ready',
          title: 'The basket keeps its bread',
          untested: ['With a hundred kinds of bread'],
        },
        isNew: true,
        isOwnerSaid: false,
      });

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect.each([
    {
      fields: {
        titel: 'The basket',
      },
      name: 'a field that nobody knows',
      says: 'titel',
    },
    {
      fields: {
        order: 'first',
      },
      name: 'a field of another kind',
      says: 'order',
    },
    {
      fields: {
        title: '',
      },
      name: 'an empty text',
      says: 'title',
    },
    {
      fields: {
        state: 'almost',
      },
      name: 'a word that the page does not know',
      says: 'one of these words: merged, ready, waiting',
    },
    {
      fields: {
        expected: {
          from: '2026-04-15T12:00:00',
          to: '2026-04-15T14:00:00Z',
        },
      },
      name: 'a time without a zone',
      says: 'end it with Z',
    },
    {
      fields: {
        expected: {
          from: '2026-04-15T16:00:00Z',
          to: '2026-04-15T14:00:00Z',
        },
      },
      name: 'a span that ends before it starts',
      says: 'ends before it starts',
    },
    {
      fields: {
        untested: ['On a phone', ''],
      },
      name: 'one item that cannot be read',
      says: 'untested',
    },
    {
      fields: {
        links: [
          {
            label: '',
            to: 'issues/12',
          },
        ],
      },
      name: 'a fault inside an item',
      says: 'label',
    },
    {
      fields: {
        links: [
          {
            to: 'https://example.com',
          },
        ],
      },
      name: 'a link that leads out of the repository',
      says: 'links',
    },
    {
      fields: {
        ticked: false,
      },
      name: 'a field that is the word of the owner',
      says: 'Only the owner writes: ticked',
    },
    {
      fields: {
        ticked: null,
      },
      name: 'taking the word of the owner away',
      says: 'Only the owner writes: ticked',
    },
    {
      fields: {
        title: null,
      },
      name: 'taking away what the page needs',
      says: 'cannot go away: title',
    },
  ])('is refused for $name', ({ fields, says }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsOf({
        collection: 'merges',
        fields,
        isNew: false,
        isOwnerSaid: false,
      });

      assert.include(Array.join(problems, '\n'), says);
    });
  });

  it.effect('names everything that is wrong at once', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsOf({
        collection: 'merges',
        fields: {
          colour: 'blue',
          state: 'almost',
          ticked: true,
        },
        isNew: false,
        isOwnerSaid: false,
      });

      const text = Array.join(problems, '\n');

      assert.include(text, 'colour');
      assert.include(text, 'Use one of these words: merged, ready, waiting');
      assert.include(text, 'Only the owner writes: ticked');
    });
  });

  it.effect('may take away what the page does without', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsOf({
        collection: 'merges',
        fields: {
          state: 'ready',
          waits: null,
        },
        isNew: false,
        isOwnerSaid: false,
      });

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('needs everything the page cannot do without only where the document is new', () => {
    return Effect.gen(function* () {
      const asNew = yield* problemsOf({
        collection: 'log',
        fields: {
          text: 'The first order went through.',
        },
        isNew: true,
        isOwnerSaid: false,
      });

      const asChange = yield* problemsOf({
        collection: 'log',
        fields: {
          text: 'The first order went through.',
        },
        isNew: false,
        isOwnerSaid: false,
      });

      assert.deepStrictEqual(asNew, ['A new document needs also: at']);
      assert.deepStrictEqual(asChange, []);
    });
  });
});
