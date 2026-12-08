import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Cause, Effect, Exit, Layer, Option, Record, Ref, String, Struct, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import { type FakeWorld, makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { cutOffAfter, factsOf, PUSH_TO_MAIN, uncut, writesOf } from '#tests/helpers/release-scenario.ts';
import { builtPage, checkoutSite, deploySite, SITE_DRY_RUN, siteRepository } from '#tests/helpers/site-scenario.ts';
import { jobsRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The commit a second release of the site is made from.
 */
const NEXT_COMMIT = 'c0ffee0000000000000000000000000000000002';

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

/**
 * The versions of the `site/prod` Deployments whose newest status is `success`, newest first.
 */
const succeededVersions = (state: World) => {
  const succeeded = Array.filter(state.deployments, (deployment) => {
    return (
      deployment.environment === 'site/prod' &&
      Option.exists(Array.head(deployment.statuses), (status) => {
        return status.state === 'success';
      })
    );
  });

  return Array.map(succeeded, (deployment) => {
    return deployment.payload.version;
  });
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('A Pages target released by the reusable workflow', (it) => {
  it.effect('builds the site, attaches it to a published GitHub Release and deploys it to Pages from that asset', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(state.tags, {
        'site@1.3.0': RELEASED_COMMIT,
      });
      assert.deepStrictEqual(
        Array.map(state.releases, (release) => {
          return [release.tag, release.draft, release.assets];
        }),
        [
          [
            'site@1.3.0',
            false,
            [
              {
                digest: Option.none(),
                name: 'acme-site-1.3.0-site.tar.gz',
              },
            ],
          ],
        ],
      );
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.3.0', RELEASED_COMMIT)));
      assert.deepStrictEqual(succeededVersions(state), ['1.3.0']);
      assert.deepStrictEqual(
        Array.map(state.deployments, (deployment) => {
          return deployment.payload.handle;
        }),
        ['site@1.3.0/acme-site-1.3.0-site.tar.gz'],
      );
    });
  });

  it.effect('changes nothing on a rerun of a finished release', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');
      const before = yield* factsOf(world);
      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts, before);
    });
  });

  it.effect('rolls back to an earlier release by deploying its asset again, never a rebuild', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');
      yield* checkoutSite(world, configFile, {
        commit: NEXT_COMMIT,
        version: '1.4.0',
      });
      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-2');
      const released = yield* Ref.get(world.state);
      const exit = yield* jobsRunOn(deploySite('1.3.0'))(world, configFile, 'run-3');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(released), Option.some(builtPage('1.4.0', NEXT_COMMIT)));
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.3.0', RELEASED_COMMIT)));
      assert.deepStrictEqual(Array.head(succeededVersions(state)), Option.some('1.3.0'));
      assert.deepStrictEqual(state.releases, released.releases);
    });
  });

  it.effect('never deploys a rerun of a cut-off run over the newer version the lane serves since', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* cutOffAfter(world, 4);
      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');
      yield* uncut(world);

      yield* checkoutSite(world, configFile, {
        commit: NEXT_COMMIT,
        version: '1.4.0',
      });

      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-2');

      yield* checkoutSite(world, configFile, {
        commit: RELEASED_COMMIT,
        version: '1.3.0',
      });

      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(servedPage(state), Option.some(builtPage('1.4.0', NEXT_COMMIT)));
      assert.deepStrictEqual(succeededVersions(state), ['1.4.0']);
    });
  });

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
    });
  });

  it.effect('refuses to roll back to a version whose GitHub Release has no site build, writing nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return {
          ...empty,
          releases: [
            {
              assets: [],
              body: 'Released by hand.',
              draft: false,
              id: 41,
              name: 'site@1.2.0',
              prerelease: false,
              tag: 'site@1.2.0',
            },
          ],
          tags: {
            'site@1.2.0': 'c0ffee0000000000000000000000000000000000',
          },
        };
      });

      const before = yield* factsOf(world);
      const exit = yield* jobsRunOn(deploySite('1.2.0'))(world, configFile, 'run-1');

      const failure = Exit.findErrorOption(exit);
      assert.deepStrictEqual(
        Option.map(failure, (error) => {
          return error._tag;
        }),
        Option.some('SiteAssetMissing'),
      );
      assert.include(Cause.pretty(Exit.isFailure(exit) ? exit.cause : Cause.empty), 'has no site build');
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts, before);
    });
  });

  it.effect('assembles the site in a dry run and deploys nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();
      const before = yield* factsOf(world);

      const exit = yield* jobsRunOn(SITE_DRY_RUN)(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      const writes = yield* writesOf(world);
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(facts, before);
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual(state.siteBuilds, ['@acme/site@1.3.0 under /widgets']);
    });
  });
});
