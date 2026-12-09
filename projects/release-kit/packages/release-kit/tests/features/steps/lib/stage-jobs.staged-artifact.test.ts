import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Exit, Layer, Option, Ref, Struct } from 'effect';
import { Digest } from 'effect/crypto';

import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildStage } from '#src/features/steps/lib/release-stages.ts';
import { publishJob } from '#src/features/steps/lib/stage-jobs.ts';
import type { BuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { makeWorld, type World } from '#tests/helpers/fake-world.ts';
import { factsOf, PUSH_TO_MAIN, widgetsRepository } from '#tests/helpers/release-scenario.ts';
import { EVERY_TARGET, inJob, writeArtifacts } from '#tests/helpers/workflow-jobs.ts';

/**
 * The run every job of these cases starts from: a push to `main` of the given configuration.
 */
const pushRun = (configFlag: string) => {
  return {
    configFlag,
    event: PUSH_TO_MAIN,
  };
};

/**
 * An artifact as the build job would have made it from another commit than the one the run releases.
 */
const builtElsewhere = (artifact: BuiltArtifact): BuiltArtifact => {
  return {
    ...artifact,
    commit: 'b0a7000000000000000000000000000000000002',
  };
};

/**
 * Points the release's tag at the commit the world releases, as a release job that tagged it would have.
 */
const tagged = (state: World) => {
  return Struct.assign(state, {
    tags: Struct.assign(state.tags, {
      'widgets@1.3.0': state.commit,
    }),
  });
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('A publish leg over a version already staged', (it) => {
  it.effect('fails a rerun that could not download the artifact as missing it, rather than as a conflict, writing nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});
      const job = inJob(world, 'run-1');
      const built = yield* job(buildStage(configFile, PUSH_TO_MAIN));
      yield* writeArtifacts(out, built);
      const downloaded = yield* readArtifacts(out);
      yield* job(publishJob(pushRun(configFile), downloaded, EVERY_TARGET));
      const staged = yield* factsOf(world);

      const exit = yield* job(publishJob(pushRun(configFile), [], EVERY_TARGET)).pipe(Effect.exit);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ArtifactMissing'));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts, staged);
    });
  });

  it.effect('fails a rerun whose artifact was built from another commit, even where the release’s tag vouches for the staged version', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});
      const job = inJob(world, 'run-1');
      const built = yield* job(buildStage(configFile, PUSH_TO_MAIN));
      yield* writeArtifacts(out, built);
      const downloaded = yield* readArtifacts(out);
      yield* job(publishJob(pushRun(configFile), downloaded, EVERY_TARGET));
      yield* Ref.update(world.state, tagged);

      const exit = yield* job(publishJob(pushRun(configFile), Array.map(downloaded, builtElsewhere), EVERY_TARGET)).pipe(Effect.exit);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ArtifactMismatch'));
    });
  });
});
