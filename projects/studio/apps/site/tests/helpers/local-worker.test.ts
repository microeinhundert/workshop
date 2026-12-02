import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { localWorker } from '#tests/helpers/local-worker.ts';

/**
 * Time a test may take to start workerd and answer a request.
 */
const WORKERD_TIMEOUT = 30_000;

/**
 * A Worker that answers every request with the greeting its `GREETING` binding holds.
 */
const GREETING_WORKER = unindent`
  export default {
    fetch(request, env) {
      return new Response(env.GREETING);
    },
  };
`;

layer(NodeServices.layer)('Local Worker', (it) => {
  it.effect(
    'serves a request with the bindings it was started with',
    () => {
      return Effect.gen(function* () {
        const worker = yield* localWorker({
          bindings: {
            GREETING: 'hello from workerd',
          },
          source: GREETING_WORKER,
        });

        const text = yield* worker.fetchText('http://studio.test/');

        assert.strictEqual(text, 'hello from workerd');
      });
    },
    WORKERD_TIMEOUT,
  );
});
