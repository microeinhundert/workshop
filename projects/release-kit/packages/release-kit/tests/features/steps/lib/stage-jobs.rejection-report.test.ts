import { assert, layer } from '@effect/vitest';
import { Cause, Effect, Exit, Function, Option } from 'effect';

import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { deployJob } from '#src/features/steps/lib/stage-jobs.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { RunnerWriteFailed } from '#src/shared/model/runner-failures.ts';
import { failureTag, stagedWorld } from '#tests/helpers/approval-scenario.ts';
import { rejectOnNpm, summaryOf } from '#tests/helpers/release-scenario.ts';
import { inJob, SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { fakeRunner } from '#tests/helpers/world-services.ts';

/**
 * The line a deploy job's summary has for the rejection of `@acme/widgets` 1.3.0 it recorded.
 */
const RECORDED_LINE = '## Deployments of widgets\n\n- @acme/widgets 1.3.0: its rejection on npmjs.com is recorded, so it is never staged again.';

/**
 * GitHub refusing to delete the draft the rejected version left, which fails the job after it recorded the rejection.
 */
const refusedDelete = Effect.failSync(() => {
  return GitHubRequestFailed.make({
    fix: 'Rerun the job.',
    message: 'GitHub refused to delete the release.',
    reason: GitHubRefused.make({
      status: 403,
    }),
  });
});

/**
 * What a case replaces of the job's platforms: how deleting the draft ends, and how writing the summary ends where the
 * case replaces that too.
 */
interface FailingDeploy {
  readonly deleting: Effect.Effect<never, GitHubRequestFailed>;
  readonly summarizing: Option.Option<Effect.Effect<void, RunnerWriteFailed>>;
}

/**
 * The `prod` deploy job of a manual run whose `reject` input names `@acme/widgets` 1.3.0, staged by `run-1` and
 * rejected on npmjs.com, with the case's replacements: its exit and the summary the run has.
 */
const rejectingDeploy = Effect.fnUntraced(function* ({ deleting, summarizing }: FailingDeploy) {
  const { configFile, world } = yield* stagedWorld();
  yield* rejectOnNpm(world, '1.3.0');
  const runner = fakeRunner(world, 'run-2');

  const exit = yield* deployJob(
    {
      configFlag: configFile,
      event: ReleaseEventSchema.cases.dispatch.make({
        branch: 'main',
        reject: {
          version: '1.3.0',
          workspace: '@acme/widgets',
        },
      }),
    },
    {
      lane: Option.some('prod'),
      target: Option.some('@acme/widgets'),
    },
  ).pipe(
    Effect.provideService(
      Runner,
      Runner.of({
        ...runner,
        summary: (markdown) => {
          return Option.getOrElse(summarizing, () => {
            return runner.summary(markdown);
          });
        },
      }),
    ),
    inJob(world, 'run-2', {
      github: {
        deleteRelease: Function.constant(deleting),
      },
    }),
    Effect.exit,
  );

  return {
    exit,
    summary: yield* summaryOf(world, 'run-2'),
  };
});

layer(SCENARIO_SERVICES)('The deploy job’s report of a recorded rejection', (it) => {
  it.effect('says in its summary that it recorded the rejection though the job then failed to delete the draft', () => {
    return Effect.gen(function* () {
      const { exit, summary } = yield* rejectingDeploy({
        deleting: refusedDelete,
        summarizing: Option.none(),
      });

      assert.deepStrictEqual(failureTag(exit), Option.some('GitHubRequestFailed'));
      assert.include(summary, RECORDED_LINE);
      assert.notInclude(summary, 'the draft GitHub Release left on widgets@1.3.0 is deleted');
    });
  });

  it.effect('says so too where the job died after it recorded the rejection, and ends with that defect', () => {
    return Effect.gen(function* () {
      const { exit, summary } = yield* rejectingDeploy({
        deleting: Effect.die('The delete died.'),
        summarizing: Option.none(),
      });

      assert.deepStrictEqual(Option.map(Exit.getCause(exit), Cause.squash), Option.some('The delete died.'));
      assert.include(summary, RECORDED_LINE);
    });
  });

  it.effect('ends with the failure of the job where the summary of the recorded rejection cannot be written', () => {
    return Effect.gen(function* () {
      const { exit, summary } = yield* rejectingDeploy({
        deleting: refusedDelete,
        summarizing: Option.some(
          RunnerWriteFailed.make({
            fix: 'Rerun the job.',
            message: 'The summary file is not writable.',
          }),
        ),
      });

      assert.deepStrictEqual(failureTag(exit), Option.some('GitHubRequestFailed'));
      assert.strictEqual(summary, '');
    });
  });

  it.effect('ends with the failure of the job where writing the summary of the recorded rejection dies', () => {
    return Effect.gen(function* () {
      const { exit } = yield* rejectingDeploy({
        deleting: refusedDelete,
        summarizing: Option.some(Effect.die('The summary died.')),
      });

      assert.deepStrictEqual(failureTag(exit), Option.some('GitHubRequestFailed'));
      assert.deepStrictEqual(Option.map(Exit.getCause(exit), Cause.hasDies), Option.some(false));
    });
  });
});
