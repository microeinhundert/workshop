import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { studio } from '#tests/helpers/studio-fixture.ts';

describe('MCP caller authentication', () => {
  it.effect('rejects a tool request without a signed-in user', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const failure = yield* fixture.toolError('compose_create', {}, null);

      assert.strictEqual(failure.message, 'Sign in to your private Studio to continue');
    });
  });

  it.effect('rejects access to another user’s draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');

      const failure = yield* fixture.toolError(
        'compose_read',
        {
          draftId: draft.id,
        },
        'bob',
      );

      assert.strictEqual(failure.message, 'Composition not found');
    });
  });
});
