import { describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath } from '#tests/helpers/addresses.ts';
import { loggedLines } from '#tests/helpers/logs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Request logging', () => {
  it.effect('logs each request without its path, ids or query', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.get(`${generationPath('results', ref)}?secret=query`);

      const infoLines = yield* loggedLines('info');
      const lines = Array.filter(infoLines, String.includes('studio_request'));
      expect(lines).not.toHaveLength(0);
      expect(Array.join(lines, '\n')).not.toMatch(new RegExp(`${ref.draft_id}|${ref.request_id}|secret|/results`, 'u'));
    });
  });
});
