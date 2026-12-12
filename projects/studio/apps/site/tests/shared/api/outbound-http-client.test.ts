import { assert, describe, it } from '@effect/vitest';
import { createRequests, respondWith, stubClient } from '@microeinhundert/test-kit';
import { Array, Effect, MutableRef } from 'effect';

import { outboundClient } from '#src/shared/api/outbound-http-client.ts';
import { recordingTracer } from '#tests/helpers/recording-tracer.ts';

/**
 * A provider address whose query carries a credential.
 */
const PROVIDER_URL = 'https://provider.example/image?key=secret';

describe('Outbound HTTP client', () => {
  it.effect('opens no span and sends no trace header for a request to a third party', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response('{}');
      });

      const client = yield* stubClient(fetch.run);
      const { spans, tracer } = recordingTracer();

      yield* outboundClient(client).get(PROVIDER_URL).pipe(Effect.scoped, Effect.withSpan('studio.request'), Effect.withTracer(tracer));

      const names = Array.map(MutableRef.get(spans), ({ name }) => {
        return name;
      });

      const traceHeaders = Array.map(createRequests(fetch)('provider.example'), ({ init }) => {
        return new Headers(init?.headers).has('traceparent');
      });

      assert.deepStrictEqual([names, traceHeaders], [['studio.request'], [false]]);
    });
  });
});
