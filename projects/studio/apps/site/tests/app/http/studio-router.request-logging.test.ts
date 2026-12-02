import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { generationPath } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Request logging', () => {
  it.effect('logs each request without its path, ids or query', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      yield* fixture.get(`${generationPath('results', ref)}?secret=query`);

      const infoLines = yield* fixture.loggedLines('info');
      const lines = Array.filter(infoLines, String.includes('studio_request'));
      assert.isNotEmpty(lines);
      assert.notMatch(Array.join(lines, '\n'), new RegExp(`${ref.draftId}|${ref.requestId}|secret|/results`, 'u'));
    });
  });
});
