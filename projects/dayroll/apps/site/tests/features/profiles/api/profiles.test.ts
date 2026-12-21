import { assert, it } from '@effect/vitest';
import { Effect, Schema, String } from 'effect';

import { client } from '#tests/helpers/client.ts';

/**
 * The smallest persisted profile with a five-credit allowance.
 */
const profile = {
  appearance: 'freckles',
  credits: 5,
  hair: 'waves',
  name: 'Lee',
  references: [],
  shoots: [],
  sizes: '',
  style: 'denim',
  wardrobe: [],
};

/**
 * Only explicit storage consent permits creation.
 */
const create = {
  consent: true,
  id: 'me',
  profile,
  revision: 'new',
};

/**
 * A write returns the revision required for the next update.
 */
const revisionOf = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      result: Schema.Struct({
        structuredContent: Schema.Struct({
          revision: Schema.String,
        }),
      }),
    }),
  ),
);

/**
 * Create a profile and use only the public reply for the next revision.
 */
const saved = Effect.gen(function* () {
  const { tool } = yield* client;
  const response = yield* tool('dayroll_save', create);
  const { result } = yield* revisionOf(response);

  return {
    revision: result.structuredContent.revision,
    tool,
  };
});

it.effect('isolates private references and summaries by owner', () => {
  return Effect.gen(function* () {
    const { tool } = yield* saved;
    const summaries = yield* tool('dayroll_profiles');
    assert.include(summaries, 'Lee');

    assert.notInclude(summaries, 'freckles');

    const details = yield* tool('dayroll_read', {
      id: 'me',
    });

    assert.include(details, 'freckles');

    const hidden = yield* tool(
      'dayroll_read',
      {
        id: 'me',
      },
      'bob',
    );

    assert.include(hidden, 'Profile unavailable');
    const foreignSummaries = yield* tool('dayroll_profiles', {}, 'bob');
    assert.notInclude(foreignSummaries, 'Lee');
  });
});

it.effect('refuses missing consent, unrecognized fields and oversized profiles', () => {
  return Effect.gen(function* () {
    const { tool } = yield* client;

    const denied = yield* tool('dayroll_save', {
      ...create,
      consent: false,
    });

    assert.include(denied, '"isError":true');

    const extra = yield* tool('dayroll_save', {
      ...create,
      extra: 1,
    });

    assert.include(extra, '"isError":true');

    const oversized = yield* tool('dayroll_save', {
      ...create,
      profile: {
        ...profile,
        style: String.repeat('x', 75_001),
      },
    });

    assert.include(oversized, '75000');

    const invalid = yield* tool('dayroll_read', {
      id: '?',
    });

    assert.include(invalid, '"isError":true');
  });
});

it.effect('rejects duplicate creation and stale writes and requires confirmation for deletion', () => {
  return Effect.gen(function* () {
    const { revision, tool } = yield* saved;
    const duplicate = yield* tool('dayroll_save', create);
    assert.include(duplicate, 'Profile changed');

    const update = yield* tool('dayroll_save', {
      ...create,
      revision,
    });

    const updated = yield* revisionOf(update);

    const stale = yield* tool('dayroll_save', {
      ...create,
      revision,
    });

    assert.include(stale, 'Profile changed');

    const obsolete = yield* tool('dayroll_delete', {
      confirm: true,
      id: 'me',
      revision,
    });

    assert.include(obsolete, 'Profile changed');

    const latest = {
      id: 'me',
      revision: updated.result.structuredContent.revision,
    };

    const unconfirmed = yield* tool('dayroll_delete', latest);
    assert.include(unconfirmed, '"isError":true');

    const removed = yield* tool('dayroll_delete', {
      ...latest,
      confirm: true,
    });

    assert.include(removed, 'deleted');

    const missing = yield* tool('dayroll_read', {
      id: 'me',
    });

    assert.include(missing, 'Profile unavailable');
  });
});

it.effect('counts previous spend against the cap and checks the current balance independently', () => {
  return Effect.gen(function* () {
    const { tool } = yield* saved;

    const quote = {
      balance: 4,
      count: 2,
      id: 'me',
      round: 0,
      spent: 1,
      unitCost: 2,
    };

    const permitted = yield* tool('dayroll_quote', quote);
    assert.include(permitted, '"withinLimit":true');

    const insufficient = yield* tool('dayroll_quote', {
      ...quote,
      balance: 3,
    });

    assert.include(insufficient, '"withinLimit":false');

    const overLimit = yield* tool('dayroll_quote', {
      ...quote,
      spent: 2,
    });

    assert.include(overLimit, '"withinLimit":false');

    const exhausted = yield* tool('dayroll_quote', {
      ...quote,
      round: 3,
    });

    assert.include(exhausted, '"isError":true');
    const foreign = yield* tool('dayroll_quote', quote, 'bob');
    assert.include(foreign, 'Profile unavailable');
  });
});
