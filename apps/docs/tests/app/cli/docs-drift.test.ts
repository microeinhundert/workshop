import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { inRealTime } from '@microeinhundert/test-kit';
import { Effect, Layer, Match, pipe, String } from 'effect';
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from 'effect/http';

import { docsDrift } from '#src/app/cli/docs-drift.ts';

/**
 * The releases a stand-in deployment lists, by the site it stands in for.
 */
const listed = (site: string) => {
  return Match.value(site).pipe(
    Match.when('current', () => {
      return HttpServerResponse.text('[{"package":"@acme/widgets","project":"widgets","version":"1.2.0"}]');
    }),
    Match.when('behind', () => {
      return HttpServerResponse.text('[{"package":"@acme/widgets","project":"widgets","version":"1.1.0"},{"package":"@acme/gone","project":"gone","version":"0.1.0"}]');
    }),
    Match.when('broken', () => {
      return HttpServerResponse.text('[{"package":"@acme/broken","project":"broken","version":"0.1.0"}]');
    }),
    Match.when('garbled', () => {
      return HttpServerResponse.text('not a list');
    }),
    Match.orElse(() => {
      return HttpServerResponse.empty({
        status: 404,
      });
    }),
  );
};

/**
 * The stand-in's answer: the registry's manifest of a package's `latest` below `/registry`, a deployment's list of
 * releases below `/<site>`.
 */
const answer = (request: HttpServerRequest.HttpServerRequest) => {
  return Match.value(request.url).pipe(
    Match.when('/registry/@acme%2fwidgets/latest', () => {
      return HttpServerResponse.json({
        gitHead: '616ca38e87b5532220bbb63192f8fe4f1a25843f',
        version: '1.2.0',
      });
    }),
    Match.when('/registry/@acme%2fbroken/latest', () => {
      return Effect.succeed(
        HttpServerResponse.empty({
          status: 503,
        }),
      );
    }),
    Match.when(
      (url) => {
        return pipe(url, String.startsWith('/registry/'));
      },
      () => {
        return Effect.succeed(
          HttpServerResponse.empty({
            status: 404,
          }),
        );
      },
    ),
    Match.orElse((url) => {
      return Effect.succeed(listed(pipe(url, String.replace(/^\/(?<site>[^/]+)\/releases\.json$/u, '$<site>'))));
    }),
  );
};

/**
 * A stand-in for the registry and the deployed site on a free loopback port, with an HTTP client that sends a path to
 * it.
 */
const standIn = HttpRouter.serve(HttpRouter.add('GET', '/*', answer), {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * The check of the stand-in deployment of the given name against the stand-in registry.
 */
const checked = (site: string) => {
  return docsDrift(`/${site}`, '/registry').pipe(inRealTime(`the check of the ${site} deployment`));
};

layer(standIn)('docsDrift', (it) => {
  it.effect("passes a deployment whose sub-sites describe npm's latest", () => {
    return Effect.gen(function* () {
      const lines = yield* checked('current');

      assert.deepStrictEqual(lines, ["widgets describes @acme/widgets@1.2.0, as npm's latest"]);
    });
  });

  it.effect("fails on a sub-site that describes another version than npm's latest, or a package npm no longer releases", () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(checked('behind'));

      assert.strictEqual(failure._tag, 'DocsBehindRelease');
      assert.include(failure.message, "widgets describes @acme/widgets@1.1.0, but npm's latest is 1.2.0");
      assert.include(failure.message, 'gone describes @acme/gone@0.1.0, but npm holds no release of it');
    });
  });

  it.effect('fails where the registry cannot tell, and where the site lists nothing or what cannot be read', () => {
    return Effect.gen(function* () {
      const unreachable = yield* Effect.flip(checked('broken'));
      const missing = yield* Effect.flip(checked('missing'));
      const garbled = yield* Effect.flip(checked('garbled'));

      assert.strictEqual(unreachable._tag, 'ReleasedVersionUnknown');
      assert.include(unreachable.message, 'the registry answered 503');
      assert.strictEqual(missing._tag, 'DeploymentUnreadable');
      assert.include(missing.message, '/missing/releases.json is not there');
      assert.strictEqual(garbled._tag, 'DeploymentUnreadable');
      assert.include(garbled.message, 'could not be read');
    });
  });
});
