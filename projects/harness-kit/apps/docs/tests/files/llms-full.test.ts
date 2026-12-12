import { assert, describe, it } from '@effect/vitest';
import { llmsFullLoader, RENDER_TIMEOUT, routeResponse } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';

describe('The llms-full.txt route', () => {
  it.effect(
    'puts every page into one file as Markdown',
    () => {
      return Effect.gen(function* () {
        const full = yield* routeResponse(llmsFullLoader);

        assert.strictEqual(full.status, 200);
        assert.include(full.type, 'text/plain');
        assert.include(full.text, '# Quick start');
        assert.include(full.text, '# Command line');
      });
    },
    RENDER_TIMEOUT,
  );
});
