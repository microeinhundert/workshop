import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess, assertSome } from '@effect/vitest/utils';
import { answerNext, createRequests, firstRequest, printing, respondWith } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, Function, pipe, String } from 'effect';

import type { Npm } from '#src/shared/api/npm.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import { answerOutagesAlternating } from '#tests/helpers/alternating-outages.ts';
import { secondsFromFirst, TRANSIENT_TRY_SECONDS } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedNpm, overScriptedNpmIn, withNpmVersion } from '#tests/helpers/scripted-npm.ts';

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

/**
 * A registry that answers an anonymous read of `@acme/widgets`'s dist-tags with 401, as npmjs.org does for a scoped
 * package it does not know, and its document with the given status.
 */
const refusingTagsRegistry = (documentStatus: number) => {
  return respondWith((url) => {
    if (pipe(url, String.includes('/dist-tags'))) {
      return jsonResponse(401, {
        error: 'Unauthorized',
      });
    }

    return jsonResponse(documentStatus, {
      name: '@acme/widgets',
      versions: {},
    });
  });
};

/**
 * The failure of a read of `@acme/widgets`'s dist-tags whose last try the registry answered with 503.
 */
const unansweredTags = () => {
  return NpmCommandFailed.make({
    fix: 'Rerun the job once the registry answers again.',
    message: 'The registry answered 503, reading the dist-tags of @acme/widgets; the registry still did not answer after up to 5 tries.',
  });
};

layer(NodeServices.layer)('npm registry reads', (it) => {
  it.effect('reads no dist-tags of a scoped package the registry refuses them for and has no document of', () => {
    return Effect.gen(function* () {
      const fetch = refusingTagsRegistry(404);

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assertExitSuccess(run.exit, {});
      assert.deepStrictEqual(
        Array.map(createRequests(fetch)(''), (request) => {
          return request.url;
        }),
        ['https://registry.npmjs.org/-/package/@acme%2fwidgets/dist-tags', 'https://registry.npmjs.org/@acme%2fwidgets'],
      );
    });
  });

  it.effect('fails a refused read of the dist-tags of a package the registry has a document of', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(quietNpm, refusingTagsRegistry(200), readTags);

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: 'Check that `npm_config_registry` names a registry release-kit may read, then rerun the job.',
          message: 'The registry answered 401, reading the dist-tags of @acme/widgets.',
          status: 401,
        }),
      );
    });
  });

  it.effect('gives a registry read up after five tries, pausing 2, 4, 8 and 16 seconds between them', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(503, {
          error: 'Service Unavailable',
        });
      });

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assertSome(Exit.findErrorOption(run.exit), unansweredTags());
      assert.deepStrictEqual(secondsFromFirst(run.sentAt), TRANSIENT_TRY_SECONDS);
    });
  });

  it.effect('gives a registry read up after five tries in all where 503s alternate with silences', () => {
    return Effect.gen(function* () {
      const fetch = taggedRegistry();

      answerOutagesAlternating(fetch);

      const run = yield* overScriptedNpm(quietNpm, fetch, readTags);

      assertSome(Exit.findErrorOption(run.exit), unansweredTags());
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
