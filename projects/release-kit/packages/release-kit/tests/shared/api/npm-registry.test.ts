import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess } from '@effect/vitest/utils';
import { firstRequest, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Function } from 'effect';

import type { Npm } from '#src/shared/api/npm.ts';
import { answerOutagesAlternating } from '#tests/helpers/alternating-outages.ts';
import { secondsFromFirst, TRANSIENT_TRY_SECONDS } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedNpm, overScriptedNpmIn, withNpmVersion } from '#tests/helpers/scripted-npm.ts';
import { printing } from '#tests/helpers/scripted-processes.ts';

/**
 * A command line that answers every command with success; registry reads run none.
 */
const quietNpm = withNpmVersion(Function.constant(printing('')));

/**
 * Reads the dist-tags of `@acme/widgets`, a registry read.
 */
const readTags = (npm: (typeof Npm)['Service']) => {
  return npm.distTags('@acme/widgets');
};

/**
 * A registry whose `@acme/widgets` has `latest` on 1.2.0.
 */
const taggedRegistry = () => {
  return respondWith(() => {
    return jsonResponse(200, {
      latest: '1.2.0',
    });
  });
};

layer(NodeServices.layer)('npm registry reads', (it) => {
  it.effect('gives a registry read up after five tries, pausing 2, 4, 8 and 16 seconds between them', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(503, {
          error: 'Service Unavailable',
        });
      });

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(secondsFromFirst(run.sentAt), TRANSIENT_TRY_SECONDS);
    });
  });

  it.effect('gives a registry read up after five tries in all where 503s alternate with silences', () => {
    return Effect.gen(function* () {
      const fetch = taggedRegistry();

      answerOutagesAlternating(fetch);

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.strictEqual(run.sentAt.length, 5);
    });
  });

  it.effect('waits as long as `Retry-After` asks before the next try of a registry read', () => {
    return Effect.gen(function* () {
      const fetch = taggedRegistry();

      answerNext(fetch, () => {
        return Promise.resolve(
          jsonResponse(
            429,
            {
              error: 'Too Many Requests',
            },
            {
              'retry-after': '10',
            },
          ),
        );
      });

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assertExitSuccess(run.exit, {
        latest: '1.2.0',
      });
      assert.deepStrictEqual(secondsFromFirst(run.sentAt), [0, 10]);
    });
  });

  it.effect('stops a registry read not answered within 30 seconds, and tries it again', () => {
    return Effect.gen(function* () {
      const fetch = taggedRegistry();

      answerNext(fetch, () => {
        return Promise.withResolvers<Response>().promise;
      });

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assertExitSuccess(run.exit, {
        latest: '1.2.0',
      });
      assert.deepStrictEqual(secondsFromFirst(run.sentAt), [0, 32]);
    });
  });

  it.effect('joins the registry and the path with one slash where `npm_config_registry` ends in one', () => {
    return Effect.gen(function* () {
      const fetch = taggedRegistry();

      const run = yield* overScriptedNpmIn({
        npm_config_registry: 'https://npm.example/registry/',
      })(quietNpm, fetch, readTags);

      assertExitSuccess(run.exit, {
        latest: '1.2.0',
      });
      assert.strictEqual(firstRequest(fetch).url, 'https://npm.example/registry/-/package/@acme%2fwidgets/dist-tags');
    });
  });
});
