import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, Option, Ref, Struct } from 'effect';

import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildJob } from '#src/features/steps/lib/build-jobs.ts';
import { publishJob } from '#src/features/steps/lib/publish-job.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { checkoutVersion, factsOf, PUSH_TO_MAIN, pushRun, widgetsRepository, writesOf } from '#tests/helpers/release-scenario.ts';
import { twoTargetsRepository } from '#tests/helpers/two-targets.ts';
import { EVERY_TARGET, inJob, SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * A manual dry run on `main`.
 */
const DRY_RUN = ReleaseEventSchema.cases.dispatch.make({
  branch: 'main',
  dryRun: true,
});

layer(SCENARIO_SERVICES)('The publish job', (it) => {
  it.effect('writes nothing in a dry run, rehearsing the publish with `npm publish --dry-run`', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const before = yield* factsOf(world);

      const exit = yield* workflowRunOn(DRY_RUN)(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      const writes = yield* writesOf(world);
      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(facts, before);
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual(state.rehearsals, ['@acme/widgets@1.3.0 latest']);
    });
  });

  it.effect('refuses to publish an artifact built from another commit than the one the run releases', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});

      const job = inJob(world, 'run-1');
      yield* job(buildJob(pushRun(configFile), out));
      yield* checkoutVersion(world, configFile, {
        commit: 'c0ffee0000000000000000000000000000000002',
        version: '1.3.0',
      });
      const downloaded = yield* readArtifacts(out);

      const exit = yield* job(
        publishJob(
          {
            configFlag: configFile,
            event: PUSH_TO_MAIN,
          },
          downloaded,
          EVERY_TARGET,
        ),
      ).pipe(Effect.exit);

      const failure = Exit.findErrorOption(exit);
      assert.deepStrictEqual(Option.map(failure, Struct.get('_tag')), Option.some('ArtifactMismatch'));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.registry, {});
    });
  });

  it.effect('publishes none of its releases where the artifact of a later one is missing', () => {
    return Effect.gen(function* () {
      const configFile = yield* twoTargetsRepository();
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});

      const job = inJob(world, 'run-1');
      yield* job(buildJob(pushRun(configFile), out));
      const downloaded = yield* readArtifacts(out);

      const exit = yield* job(
        publishJob(
          pushRun(configFile),
          Array.filter(downloaded, ({ workspace }) => {
            return workspace === '@acme/gadgets';
          }),
          EVERY_TARGET,
        ),
      ).pipe(Effect.exit);

      const facts = yield* factsOf(world);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ArtifactMissing'));
      assert.deepStrictEqual(facts.registry, {});
    });
  });

  it.effect('publishes only the target and lane its matrix entry names', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});

      const job = inJob(world, 'run-1');
      yield* job(buildJob(pushRun(configFile), out));
      const downloaded = yield* readArtifacts(out);

      yield* job(
        publishJob(
          {
            configFlag: configFile,
            event: PUSH_TO_MAIN,
          },
          downloaded,
          {
            lane: Option.some('prod'),
            target: Option.some('@acme/gadgets'),
          },
        ),
      );

      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.registry, {});
    });
  });

  it.effect('reruns a publish leg that already staged its version from the same artifact, attesting nothing again', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});
      const job = inJob(world, 'run-1');
      yield* job(buildJob(pushRun(configFile), out));
      const downloaded = yield* readArtifacts(out);
      const first = yield* job(publishJob(pushRun(configFile), downloaded, EVERY_TARGET));
      const staged = yield* factsOf(world);

      const exit = yield* job(publishJob(pushRun(configFile), downloaded, EVERY_TARGET)).pipe(Effect.exit);

      assert.deepStrictEqual(Array.map(first, Struct.get('version')), ['1.3.0']);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.none());
      assert.deepStrictEqual(Exit.getSuccess(exit).pipe(Option.map(Array.length)), Option.some(0));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts, staged);
    });
  });
});
