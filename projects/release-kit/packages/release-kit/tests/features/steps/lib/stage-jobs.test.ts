import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, FileSystem, Option, Path, Record, Ref, Struct } from 'effect';

import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildJob } from '#src/features/steps/lib/job-runs.ts';
import { publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import { jobMatrices } from '#src/features/steps/model/job-matrices.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { jobToken } from '#tests/helpers/job-token.ts';
import { checkoutVersion, factsOf, PUSH_TO_MAIN, rejectOnNpm, WIDGETS_CONFIG, widgetsRepository, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { shippedJob, shippedJobs } from '#tests/helpers/shipped-jobs.ts';
import { staleOnce } from '#tests/helpers/stale-reads.ts';
import { EVERY_TARGET, inJob, SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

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

/**
 * A repository whose Project releases two npm targets in one run, `@acme/gadgets` 2.0.0 and `@acme/widgets` 1.3.0: the
 * path of its configuration file.
 */
const twoTargetsRepository = Effect.fn('twoTargetsRepository')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const configFile = yield* widgetsRepository('1.3.0', {
    ...WIDGETS_CONFIG,
    targets: [
      {
        kind: 'npm',
        tag: 'gadgets@{version}',
        workspace: '@acme/gadgets',
      },
      {
        kind: 'npm',
        tag: 'widgets@{version}',
        workspace: '@acme/widgets',
      },
    ],
  });

  const gadgets = path.join(path.dirname(configFile), 'packages', 'gadgets');

  yield* fileSystem.makeDirectory(gadgets, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(gadgets, 'package.json'), '{ "name": "@acme/gadgets", "repository": { "type": "git", "url": "git+https://github.com/acme/widgets.git" }, "version": "2.0.0" }');
  yield* fileSystem.writeFileString(path.join(gadgets, 'CHANGELOG.md'), '# @acme/gadgets\n\n## 2.0.0\n\n### Major Changes\n\n- 1a2b3c4: Gadgets fold flat.\n');

  return configFile;
});

layer(SCENARIO_SERVICES)('The reusable workflow as separate jobs', (it) => {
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

  it.effect('tags and drafts none of its releases where the artifact of a later one is missing', () => {
    return Effect.gen(function* () {
      const configFile = yield* twoTargetsRepository();
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});

      const job = inJob(world, 'run-1');
      yield* job(buildJob(pushRun(configFile), out));
      const downloaded = yield* readArtifacts(out);
      yield* job(publishJob(pushRun(configFile), downloaded, EVERY_TARGET));
      const staged = yield* factsOf(world);

      const exit = yield* job(
        releaseJob(
          pushRun(configFile),
          Array.filter(downloaded, ({ workspace }) => {
            return workspace === '@acme/gadgets';
          }),
        ),
      ).pipe(Effect.exit);

      const facts = yield* factsOf(world);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ArtifactMissing'));
      assert.deepStrictEqual(Record.keys(staged.registry), ['@acme/gadgets', '@acme/widgets']);
      assert.deepStrictEqual(facts, staged);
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

  it.effect('deletes the drafts of a version npm freed on a rejection without asking for its artifact', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      yield* workflowRun(world, configFile, 'run-1');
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
      yield* workflowRun(world, configFile, 'run-1');

      const seeing = yield* observedProjectPlan(configFile, PUSH_TO_MAIN).pipe(inJob(world, 'run-2'));

      const publish = yield* Effect.flatMap(shippedJobs(), (jobs) => {
        return shippedJob(jobs, 'publish');
      });

      const blind = yield* observedProjectPlan(configFile, PUSH_TO_MAIN).pipe(inJob(world, 'run-2', jobToken(world, publish)));

      assert.deepStrictEqual(jobMatrices(seeing.plan, {}, Option.none()), {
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
      assert.isTrue(jobMatrices(blind.plan, {}, Option.none()).releases);
    });
  });
});
