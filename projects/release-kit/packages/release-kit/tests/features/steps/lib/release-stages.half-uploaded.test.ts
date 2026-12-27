import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Ref, Struct } from 'effect';

import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { attachedAsset, halfUploaded } from '#tests/helpers/release-assets.ts';
import { cutOffAfter, uncut, widgetsRepository, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { siteRepository } from '#tests/helpers/site-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * Leaves every asset of the world's releases half uploaded, as GitHub may after an upload that broke off.
 */
const breakUploads = (world: FakeWorld) => {
  return Ref.update(world.state, (state) => {
    return Struct.assign(state, {
      releases: halfUploaded(state.releases),
    });
  });
};

/**
 * The world's releases: each id with its assets.
 */
const releasedAssets = Effect.fnUntraced(function* (world: FakeWorld) {
  const state = yield* Ref.get(world.state);

  return Array.map(state.releases, (release) => {
    return [release.id, release.draft, release.assets];
  });
});

layer(SCENARIO_SERVICES)('Release stages after an upload that broke off', (it) => {
  it.effect('a later run deletes the half-uploaded npm tarball and attaches it whole', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      yield* workflowRun(world, configFile, 'run-1');
      yield* breakUploads(world);
      yield* cutOffAfter(world, 1000);

      const exit = yield* workflowRun(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const releases = yield* releasedAssets(world);
      const writes = yield* writesOf(world);
      assert.deepStrictEqual(releases, [[2, true, [attachedAsset(2, 'acme-widgets-1.3.0.tgz')]]]);
      assert.strictEqual(writes, 2);
    });
  });

  it.effect('a later run deletes the half-uploaded site build, attaches it whole and publishes the release', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();
      // The run's third write is the upload, after the tag and the draft.
      yield* cutOffAfter(world, 3);
      yield* workflowRun(world, configFile, 'run-1');
      yield* uncut(world);
      yield* breakUploads(world);

      const exit = yield* workflowRun(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const releases = yield* releasedAssets(world);
      assert.deepStrictEqual(releases, [[1, false, [attachedAsset(1, 'acme-site-1.3.0-site.tar.gz')]]]);
    });
  });
});
