import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Layer, Option, Record, Ref, String, Struct, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import { type FakeWorld, makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { cutOffAfter, PUSH_TO_MAIN, uncut } from '#tests/helpers/release-scenario.ts';
import { builtPage, siteRepository } from '#tests/helpers/site-scenario.ts';
import { jobsRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * Records on every release asset the digest of its contents, as GitHub records it at the upload (the fake records
 * none).
 */
const recordDigests = Effect.fnUntraced(function* (world: FakeWorld) {
  const digest = yield* Digest.Digest;
  const state = yield* Ref.get(world.state);

  const digests = yield* Effect.forEach(
    Record.toEntries(state.assetContents),
    ([key, text]) => {
      return Effect.map(digest.digestHex(Digest.sha256, new TextEncoder().encode(text)), (hex) => {
        return Tuple.make(key, `sha256:${hex}`);
      });
    },
    {
      concurrency: 1,
    },
  );

  const byAsset = Record.fromEntries(digests);

  yield* Ref.set(
    world.state,
    Struct.assign(state, {
      releases: Array.map(state.releases, (release) => {
        return Struct.assign(release, {
          assets: Array.map(release.assets, (asset) => {
            return Struct.assign(asset, {
              digest: Record.get(byAsset, `${release.id}/${asset.name}`),
            });
          }),
        });
      }),
    }),
  );
});

/**
 * The page GitHub Pages serves now, none before a deployment.
 */
const servedPage = (state: World) => {
  return Option.flatMap(state.pages, Record.get('index.html'));
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('The site build a Pages deployment downloads', (it) => {
  it.effect('deploys a site build whose bytes match the digest GitHub recorded at its upload', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* cutOffAfter(world, 4);
      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');
      yield* uncut(world);
      yield* recordDigests(world);

      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.3.0', RELEASED_COMMIT)));
    });
  });

  it.effect('refuses to deploy a site build whose bytes differ from the digest GitHub recorded at its upload', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* cutOffAfter(world, 4);
      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');
      yield* uncut(world);
      yield* recordDigests(world);

      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          assetContents: Record.map(state.assetContents, String.replaceAll('1.3.0', '6.6.6')),
        });
      });

      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');

      const failure = Exit.findErrorOption(exit);
      assert.deepStrictEqual(
        Option.map(failure, (error) => {
          return error._tag;
        }),
        Option.some('SiteAssetAltered'),
      );
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(state), Option.none());
      assert.deepStrictEqual(
        Array.map(state.deployments, (deployment) => {
          return Array.map(deployment.statuses, Struct.get('state'));
        }),
        [],
      );
    });
  });
});
