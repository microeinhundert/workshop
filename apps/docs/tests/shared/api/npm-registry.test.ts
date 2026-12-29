import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { inRealTime, neverAnswering, scriptedFetch, stubClient } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Layer, Match, Option } from 'effect';
import { HttpClient, HttpRouter, type HttpServerRequest, HttpServerResponse } from 'effect/http';
import { TestClock } from 'effect/testing';

import { releasedVersion } from '#src/shared/api/npm-registry.ts';
import { ReleasedVersion } from '#src/shared/model/released-version.ts';

/**
 * The commit the stand-in says its releases were published from.
 */
const COMMIT = '616ca38e87b5532220bbb63192f8fe4f1a25843f';

/**
 * The stand-in's answer to a request for the version a package's `latest` names, by the path the request names. A
 * version staged and not yet approved is not there: the registry answers for `latest` alone.
 */
const answer = (request: HttpServerRequest.HttpServerRequest) => {
  return Match.value(request.url).pipe(
    Match.when('/@acme%2fwidgets/latest', () => {
      return HttpServerResponse.json({
        gitHead: COMMIT,
        name: '@acme/widgets',
        version: '1.2.0',
      });
    }),
    Match.when('/@acme%2fgadgets/latest', () => {
      return HttpServerResponse.json({
        gitHead: COMMIT,
        name: '@acme/gadgets',
        version: '0.3.0-rc.1',
      });
    }),
    Match.when('/@acme%2fbroken/latest', () => {
      return Effect.succeed(
        HttpServerResponse.empty({
          status: 503,
        }),
      );
    }),
    Match.when('/@acme%2fgarbled/latest', () => {
      return Effect.succeed(HttpServerResponse.text('not json'));
    }),
    Match.orElse(() => {
      return Effect.succeed(
        HttpServerResponse.empty({
          status: 404,
        }),
      );
    }),
  );
};

/**
 * A stand-in for the npm registry on a free loopback port, with an HTTP client that sends a path to it.
 */
const standInRegistry = HttpRouter.serve(HttpRouter.add('GET', '/*', answer), {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * What the stand-in says of the named package. The registry's address is empty, so the request names a path alone,
 * which the test's client sends to the stand-in.
 */
const askedOf = (name: string) => {
  return releasedVersion('', name).pipe(inRealTime(`the stand-in registry's answer for ${name}`));
};

layer(standInRegistry)('releasedVersion', (it) => {
  it.effect('reads the version `latest` names and its commit, the scoped name escaped as the registry wants it', () => {
    return Effect.gen(function* () {
      const asked = yield* askedOf('@acme/widgets');

      assert.deepStrictEqual(
        asked,
        ReleasedVersion.cases.Released.make({
          commit: Option.some(COMMIT),
          version: '1.2.0',
        }),
      );
    });
  });

  it.effect('takes a `latest` that is a prerelease, and a package the registry does not hold, for no release', () => {
    return Effect.gen(function* () {
      const prerelease = yield* askedOf('@acme/gadgets');
      const unknown = yield* askedOf('@acme/unknown');

      assert.deepStrictEqual(prerelease, ReleasedVersion.cases.Unreleased.make({}));
      assert.deepStrictEqual(unknown, ReleasedVersion.cases.Unreleased.make({}));
    });
  });

  it.effect('answers a registry that fails or answers what cannot be read as unreachable, never with a version', () => {
    return Effect.gen(function* () {
      const failed = yield* askedOf('@acme/broken');
      const garbled = yield* askedOf('@acme/garbled');

      assert.deepStrictEqual(
        failed,
        ReleasedVersion.cases.RegistryUnreachable.make({
          reason: 'the registry answered 503',
        }),
      );
      assert.isTrue(ReleasedVersion.guards.RegistryUnreachable(garbled));
    });
  });

  it.effect('answers a registry that refuses the connection as unreachable, saying what the transport said', () => {
    return Effect.gen(function* () {
      const refused = scriptedFetch(() => {
        return Promise.reject(
          new TypeError('fetch failed', {
            cause: new Error('connect ECONNREFUSED 127.0.0.1:4873'),
          }),
        );
      });

      const client = yield* stubClient(refused.run);
      const asked = yield* releasedVersion('http://127.0.0.1:4873', '@acme/widgets').pipe(Effect.provideService(HttpClient.HttpClient, client));

      assert.deepStrictEqual(
        asked,
        ReleasedVersion.cases.RegistryUnreachable.make({
          reason: 'the registry could not be reached (TransportError: TypeError: fetch failed)',
        }),
      );
    });
  });

  it.effect('answers a registry that does not answer within 20 seconds as unreachable', () => {
    return Effect.gen(function* () {
      const client = yield* stubClient(neverAnswering().run);
      const fiber = yield* releasedVersion('http://127.0.0.1:4873', '@acme/widgets').pipe(Effect.provideService(HttpClient.HttpClient, client), Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(20));

      const asked = yield* Fiber.join(fiber);

      assert.deepStrictEqual(
        asked,
        ReleasedVersion.cases.RegistryUnreachable.make({
          reason: 'the registry did not answer within 20 seconds',
        }),
      );
    });
  });
});
