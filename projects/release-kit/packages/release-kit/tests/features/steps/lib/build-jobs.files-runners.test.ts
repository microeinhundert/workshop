import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Record, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { type FakeWorld, makeWorld, type World } from '#tests/helpers/fake-world.ts';
import { shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { meetingPoint } from '#tests/helpers/meeting-point.ts';
import { cutOffAfter, factsOf, PUSH_TO_MAIN, uncut, writesOf } from '#tests/helpers/release-scenario.ts';
import { RUNNERS_CONFIG } from '#tests/helpers/runner-files.ts';
import { SCENARIO_SERVICES, workflowAttempts, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The writes of a run that releases the three files: the tag, the draft, an upload per file, the Deployment, its
 * `in_progress`, the publication and its `success`.
 */
const RELEASE_WRITES = 9;

/**
 * What the world shows of the release once every file is out.
 */
const RELEASED = {
  deployments: ['1.3.0: success < in_progress'],
  latest: null,
  releases: {
    'widgets@1.3.0': 'published with schema.json, widgets-1.3.0-macos.tar.gz, manual.pdf',
  },
};

/**
 * Sets whether the `manual` script makes its file, as a build that works and one that is broken.
 */
const manualBuilds = (world: FakeWorld, builds: boolean) => {
  return Ref.update(world.state, (state): World => {
    return Struct.assign(state, {
      scriptOutputs: {
        ...state.scriptOutputs,
        manual: builds
          ? {
              'dist/manual.pdf': 'printed',
            }
          : {},
      },
    });
  });
};

/**
 * The attempts of a run for a push to the default branch.
 */
const pushAttempts = workflowAttempts({
  event: PUSH_TO_MAIN,
});

/**
 * A repository whose Project builds its files on three runners, and a world whose GitHub knows nothing of it.
 */
const runnersProject = Effect.gen(function* () {
  const configFile = yield* filesRepository('1.3.0', RUNNERS_CONFIG);
  const world = yield* makeWorld();

  yield* manualBuilds(world, true);

  return {
    attempts: yield* pushAttempts(world, configFile, 'run-1'),
    configFile,
    world,
  };
});

/**
 * {@link RUNNERS_CONFIG} with the npm package of another workspace, `@acme/gadgets`, beside it, each in a lane of its
 * own.
 */
const WITH_PACKAGE: ReleaseConfigInput = {
  ...RUNNERS_CONFIG,
  lanes: {
    downloads: {
      approval: false,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  targets: [
    ...Array.map(RUNNERS_CONFIG.targets, (target) => {
      return {
        ...target,
        lanes: Array.of('downloads'),
      };
    }),
    {
      kind: 'npm',
      lanes: ['prod'],
      tag: 'gadgets@{version}',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * The scripts run in a world, in the order they ran in.
 */
const scriptsOf = (world: FakeWorld) => {
  return Effect.map(Ref.get(world.state), ({ scriptRuns }) => {
    return scriptRuns;
  });
};

layer(SCENARIO_SERVICES)('Release of files built on runners of their own', (it) => {
  it.effect('attaches what every job built to one release, each script run once', () => {
    return Effect.gen(function* () {
      const { attempts, world } = yield* runnersProject;

      const writes = yield* writesDuring(world, attempts.all);

      const shown = yield* shownFiles(world);
      const scripts = yield* scriptsOf(world);
      assert.deepStrictEqual(shown, RELEASED);
      assert.strictEqual(writes, RELEASE_WRITES);
      assert.sameMembers([...scripts], ['widgets: compile', 'widgets: manual']);
    });
  });

  it.effect('hands over the bytes each runner built', () => {
    return Effect.gen(function* () {
      const { attempts, world } = yield* runnersProject;

      yield* attempts.all;

      const { assetContents, commit } = yield* Ref.get(world.state);
      assert.include(Record.values(assetContents), `printed from ${commit}`);
    });
  });

  it.effect.each<{
    readonly again: 'all' | 'failed';
    readonly write: number;
  }>(
    Array.flatMap(Array.range(1, RELEASE_WRITES), (write) => {
      return [
        {
          again: 'all',
          write,
        },
        {
          again: 'failed',
          write,
        },
      ];
    }),
  )('ends in the same world when the run is cut off after write $write and its $again jobs run again', ({ again, write }) => {
    return Effect.gen(function* () {
      const uninterrupted = yield* runnersProject;
      yield* uninterrupted.attempts.all;
      const expected = yield* factsOf(uninterrupted.world);
      const { attempts, world } = yield* runnersProject;
      yield* cutOffAfter(world, write);
      const cut = yield* attempts.all;
      yield* uncut(world);

      const exit = yield* attempts[again];

      const facts = yield* factsOf(world);
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(exit)], [true, true]);
      assert.deepStrictEqual(facts, expected);
    });
  });

  it.effect('writes nothing where the job of one runner fails while the others succeed', () => {
    return Effect.gen(function* () {
      const { attempts, world } = yield* runnersProject;
      yield* manualBuilds(world, false);

      const writes = yield* writesDuring(world, Effect.asVoid(attempts.all));

      const scripts = yield* scriptsOf(world);
      const { releases, tags } = yield* factsOf(world);
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual([releases, tags], [[], {}]);
      assert.sameMembers([...scripts], ['widgets: compile', 'widgets: manual']);
    });
  });

  it.effect('fails the run with the failure of the job of one runner', () => {
    return Effect.gen(function* () {
      const { attempts, world } = yield* runnersProject;
      yield* manualBuilds(world, false);

      const exit = yield* attempts.all;

      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseFileRefused'));
    });
  });

  it.effect('publishes no npm package of the Project before every file is built', () => {
    return Effect.gen(function* () {
      const configFile = yield* filesRepository('1.3.0', WITH_PACKAGE);
      const world = yield* makeWorld();
      const attempts = yield* pushAttempts(world, configFile, 'run-1');

      const failed = yield* attempts.all;
      const writes = yield* writesOf(world);
      yield* manualBuilds(world, true);
      const exit = yield* attempts.failed;

      const { registry, tags } = yield* factsOf(world);
      assert.deepStrictEqual(failureTag(failed), Option.some('ReleaseFileRefused'));
      assert.strictEqual(writes, 0);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(Record.keys(registry), ['@acme/gadgets']);
      assert.sameMembers(Record.keys(tags), ['gadgets@2.0.0', 'widgets@1.3.0']);
    });
  });

  it.effect('ends as a fresh run where only the failed job runs again, without building the other files again', () => {
    return Effect.gen(function* () {
      const uninterrupted = yield* runnersProject;
      yield* uninterrupted.attempts.all;
      const expected = yield* factsOf(uninterrupted.world);
      const { attempts, world } = yield* runnersProject;
      yield* manualBuilds(world, false);
      yield* attempts.all;
      const before = yield* scriptsOf(world);
      yield* manualBuilds(world, true);

      const exit = yield* attempts.failed;

      const scripts = yield* scriptsOf(world);
      const facts = yield* factsOf(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(facts, expected);
      assert.deepStrictEqual(Array.drop(scripts, before.length), ['widgets: manual']);
    });
  });

  it.effect('builds every file in a dry run and writes nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* runnersProject;

      const dryRun = workflowRunOn(
        ReleaseEventSchema.cases.dispatch.make({
          branch: 'main',
          dryRun: true,
        }),
      );

      const writes = yield* writesDuring(world, dryRun(world, configFile, 'run-dry'));

      const scripts = yield* scriptsOf(world);
      assert.strictEqual(writes, 0);
      assert.sameMembers([...scripts], ['widgets: compile', 'widgets: manual']);
    });
  });

  it.effect('ends two concurrent runs of one version in the world of one run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* runnersProject;
      const meeting = yield* meetingPoint(2);
      const contendedRun = workflowRunOn(PUSH_TO_MAIN, meeting.meet);

      const exits = yield* Effect.all([contendedRun(world, configFile, 'run-1'), contendedRun(world, configFile, 'run-2')], {
        concurrency: 'unbounded',
      });

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(Array.map(exits, Exit.isSuccess), [true, true]);
      assert.deepStrictEqual(shown, RELEASED);
    });
  });
});
