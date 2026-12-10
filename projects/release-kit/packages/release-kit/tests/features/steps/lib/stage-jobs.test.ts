import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Exit, Layer, Option, Ref, Struct } from 'effect';
import { Digest } from 'effect/crypto';

import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildStage } from '#src/features/steps/lib/release-stages.ts';
import { publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import { jobMatrices } from '#src/features/steps/model/job-matrices.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { approveOnNpm, checkoutVersion, factsOf, PUSH_TO_MAIN, rejectOnNpm, summaryOf, widgetsRepository, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { staleOnce } from '#tests/helpers/stale-reads.ts';
import { draftBlind, EVERY_TARGET, inJob, jobsRunOn, writeArtifacts } from '#tests/helpers/workflow-jobs.ts';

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
 * A manual dry run on `main`.
 */
const DRY_RUN = ReleaseEventSchema.cases.dispatch.make({
  branch: 'main',
  dryRun: true,
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('The reusable workflow as separate jobs', (it) => {
  it.effect('ends where one job running every stage ends: staged, tagged, drafted and awaiting approval', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const inOneJob = yield* makeWorld();
      const inJobs = yield* makeWorld();

      yield* workflowRun(inOneJob, configFile, 'run-1');
      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(inJobs, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const expected = yield* factsOf(inOneJob);
      const facts = yield* factsOf(inJobs);
      assert.deepStrictEqual(facts, expected);
      const summary = yield* summaryOf(inJobs, 'run-1');
      assert.include(summary, '### Awaiting approval\n\n- @acme/widgets 1.3.0 (widgets@1.3.0)');
    });
  });

  it.effect('finishes an approved version in a later run of the jobs as one job would', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const inOneJob = yield* makeWorld();
      const inJobs = yield* makeWorld();

      yield* workflowRun(inOneJob, configFile, 'run-1');
      yield* jobsRunOn(PUSH_TO_MAIN)(inJobs, configFile, 'run-1');
      yield* approveOnNpm(inOneJob, '1.3.0');
      yield* approveOnNpm(inJobs, '1.3.0');
      yield* workflowRun(inOneJob, configFile, 'run-2');
      const exit = yield* jobsRunOn(PUSH_TO_MAIN)(inJobs, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const expected = yield* factsOf(inOneJob);
      const facts = yield* factsOf(inJobs);
      assert.deepStrictEqual(facts, expected);
    });
  });

  it.effect('writes nothing in a dry run, rehearsing the publish with `npm publish --dry-run`', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const before = yield* factsOf(world);

      const exit = yield* jobsRunOn(DRY_RUN)(world, configFile, 'run-1');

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
      const built = yield* job(buildStage(configFile, PUSH_TO_MAIN));

      yield* writeArtifacts(out, built);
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

  it.effect('publishes only the target and lane its matrix entry names', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});

      const job = inJob(world, 'run-1');
      const built = yield* job(buildStage(configFile, PUSH_TO_MAIN));

      yield* writeArtifacts(out, built);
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
      const built = yield* job(buildStage(configFile, PUSH_TO_MAIN));

      yield* writeArtifacts(out, built);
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

  it.effect('deletes the drafts of a version npm freed on a rejection without asking for its artifact', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');
      yield* rejectOnNpm(world, '1.3.0');
      // The plan reads the tag before the run in flight wrote it, the probe after: the plan still releases the version.
      const tag = yield* staleOnce(fakeGitHub(world).tag);

      const exit = yield* releaseJob(pushRun(configFile), []).pipe(
        inJob(world, 'run-2', {
          github: {
            tag,
          },
        }),
        Effect.exit,
      );

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.none());
      const facts = yield* factsOf(world);
      assert.isFalse(Array.some(facts.releases, Struct.get('draft')));
    });
  });

  it.effect('hands the later jobs no publish leg for a version awaiting approval, which only a plan seeing drafts tells', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');

      const seeing = yield* observedProjectPlan(configFile, PUSH_TO_MAIN).pipe(inJob(world, 'run-2'));
      const blind = yield* observedProjectPlan(configFile, PUSH_TO_MAIN).pipe(inJob(world, 'run-2', draftBlind(world)));

      assert.deepStrictEqual(jobMatrices(seeing.plan, {}), {
        deploy: [
          {
            lane: 'prod',
            target: '@acme/widgets',
          },
        ],
        pages: [],
        publish: [],
        releases: false,
        releaseSecret: '',
      });
      assert.isTrue(jobMatrices(blind.plan, {}).releases);
    });
  });

  it.effect('ends as one job ends when the build and publish jobs see no drafts, their token reading only', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const inOneJob = yield* makeWorld();
      const inJobs = yield* makeWorld();

      yield* workflowRun(inOneJob, configFile, 'run-1');
      yield* jobsRunOn(PUSH_TO_MAIN, draftBlind(inJobs))(inJobs, configFile, 'run-1');
      yield* approveOnNpm(inOneJob, '1.3.0');
      yield* approveOnNpm(inJobs, '1.3.0');
      yield* workflowRun(inOneJob, configFile, 'run-2');
      const exit = yield* jobsRunOn(PUSH_TO_MAIN, draftBlind(inJobs))(inJobs, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const expected = yield* factsOf(inOneJob);
      const facts = yield* factsOf(inJobs);
      assert.deepStrictEqual(facts, expected);
    });
  });
});
