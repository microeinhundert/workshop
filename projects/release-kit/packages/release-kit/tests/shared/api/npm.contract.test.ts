import { NodeServices } from '@effect/platform-node';
import { describe, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { printing } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Effect, Function, Layer, Option, pipe, String } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { DEFAULT_REGISTRY } from '#src/shared/api/npm-registry.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { StageIdSchema } from '#src/shared/model/npm-records.ts';
import { makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { LIVE_PLATFORM, liveContractsRun } from '#tests/helpers/live-contracts.ts';
import { MISSING_PACKAGE, type NpmFacts, npmReadContract } from '#tests/helpers/platform-contracts.ts';
import { overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * What the fake and the scripted registry hold: `@acme/widgets@1.2.0` published from {@link RELEASED_COMMIT}, with
 * `latest` on it.
 */
const KNOWN_FACTS: NpmFacts = {
  distTag: 'latest',
  distTagVersion: Option.some('1.2.0'),
  name: '@acme/widgets',
  published: {
    gitHead: Option.some(RELEASED_COMMIT),
    shasum: Option.some('sha1-widgets'),
    status: 'published',
    version: '1.2.0',
  },
};

/**
 * What the public registry holds for good: `effect@3.0.0`, published from a tarball, so with no commit recorded, and a
 * `latest` tag whose version moves.
 */
const LIVE_FACTS: NpmFacts = {
  distTag: 'latest',
  distTagVersion: Option.none(),
  name: 'effect',
  published: {
    gitHead: Option.none(),
    shasum: Option.some('6494991da1f5ea0250960acd842d0812aed7bcc4'),
    status: 'published',
    version: '3.0.0',
  },
};

/**
 * A registry that holds {@link KNOWN_FACTS} and knows no other package.
 */
const scriptedRegistry = () => {
  return respondWith((url) => {
    if (pipe(url, String.includes(MISSING_PACKAGE))) {
      return jsonResponse(404, {
        error: 'Not found',
      });
    }

    if (pipe(url, String.includes('/dist-tags'))) {
      return jsonResponse(200, {
        latest: '1.2.0',
      });
    }

    return jsonResponse(200, {
      'dist-tags': {
        latest: '1.2.0',
      },
      versions: {
        '1.2.0': {
          dist: {
            shasum: 'sha1-widgets',
          },
          gitHead: RELEASED_COMMIT,
        },
      },
    });
  });
};

/**
 * Whether the contract runs against the public registry too: an opted-in run without a network, or behind a proxy that
 * refuses the registry, skips it.
 */
const live = await liveContractsRun(HttpClientRequest.get(`${DEFAULT_REGISTRY}/-/package/effect/dist-tags`).pipe(Effect.succeedSome));

/**
 * The world of the fake: {@link KNOWN_FACTS}' package published, with `latest` on it.
 */
const seedRegistry = (empty: World): World => {
  return {
    ...empty,
    distTags: {
      '@acme/widgets': {
        latest: '1.2.0',
      },
    },
    registry: {
      '@acme/widgets': {
        '1.2.0': {
          distTag: 'latest',
          gitHead: RELEASED_COMMIT,
          integrity: 'sha512-widgets',
          shasum: 'sha1-widgets',
          stageId: StageIdSchema.make('stage-1'),
          status: 'published',
        },
      },
    },
  };
};

describe('the npm reads contract', () => {
  layer(NodeServices.layer)('on the fake', (it) => {
    it.effect.each(npmReadContract(KNOWN_FACTS))('$title', ({ check }) => {
      return Effect.gen(function* () {
        const world = yield* makeWorld(seedRegistry);

        yield* inWorld(world, 'contract')(check);
      });
    });
  });

  layer(NodeServices.layer)('on the live service over a scripted registry', (it) => {
    it.effect.each(npmReadContract(KNOWN_FACTS))('$title', ({ check }) => {
      return Effect.gen(function* () {
        const run = yield* overScriptedNpm(
          withNpmVersion(Function.constant(printing(''))),
          scriptedRegistry(),
          Effect.fnUntraced(function* (npm) {
            return yield* Effect.provideService(check, Npm, npm);
          }),
        );

        yield* run.exit;
      });
    });
  });

  describe.runIf(live)('on the live service against the public registry, opted in with RELEASE_KIT_LIVE_CONTRACTS=1', () => {
    layer(Layer.provideMerge(Npm.layer, LIVE_PLATFORM), {
      excludeTestServices: true,
    })('reads only', (it) => {
      it.effect.each(npmReadContract(LIVE_FACTS))('$title', ({ check }) => {
        return check;
      });
    });
  });
});
