import { Array, Cause, Effect, Exit, Function, Option, Predicate, Struct } from 'effect';

import { recordRejectionInput } from '#src/features/approval/lib/rejection-input.ts';
import { type LoadedConfig, loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { probeNpm } from '#src/features/kinds/lib/npm-kind.ts';
import { observedPlanOf } from '#src/features/plan/lib/project-plan.ts';
import { isDryRun, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { emptyPlan, type PlannedRelease, type ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { dryRunNotice } from '#src/features/steps/lib/dry-run.ts';
import { withoutRefused } from '#src/features/steps/lib/files-release.ts';
import { settleFiles } from '#src/features/steps/lib/files-settlement.ts';
import { deployStep } from '#src/features/steps/lib/npm-approval-step.ts';
import { moveLanes } from '#src/features/steps/lib/npm-lane-step.ts';
import { eachRelease } from '#src/features/steps/lib/planned-releases.ts';
import { followersOf, settleMade } from '#src/features/steps/lib/release-stages.ts';
import { awaitSiteSignOffs } from '#src/features/steps/lib/site-jobs.ts';
import { type JobScope, scopedPlan, type StageRun } from '#src/features/steps/model/job-scope.ts';
import { type DeployReport, deploySummary, type ReleaseOutcome } from '#src/features/steps/model/run-summary.ts';
import { Runner } from '#src/shared/api/runner.ts';
import type { RunnerWriteFailed } from '#src/shared/model/runner-failures.ts';

/**
 * The `Deploy` step of a planned release still unsettled, none for a version npm freed on a rejection, and how its
 * `Publish` read back.
 */
const settleRelease = Effect.fn('settleRelease')(function* (config: ReleaseConfig, release: PlannedRelease) {
  const publish = yield* probeNpm(config, release, Option.none());

  if (publish !== 'refused') {
    yield* deployStep(config, release, publish);
  }

  const outcome: ReleaseOutcome = {
    publish,
    release,
  };

  return outcome;
});

/**
 * The deploy job's steps for the part of the plan in its scope: the `Deploy` step of each planned release still
 * unsettled ({@link settleRelease}), the versions made before settled (awaiting approval, approved, superseded or
 * rejected), the lanes moved (promotions, a manual run's deployment, sign-offs awaited, drift corrected), each Pages
 * site awaiting its sign-off recorded, and the versions of files settled ({@link settleFiles}), with whose outcome it
 * answers.
 */
const settleScope = Effect.fn('settleScope')(function* (config: ReleaseConfig, scoped: ReleasePlan) {
  const outcomes = yield* eachRelease(scoped.releases, (release) => {
    return settleRelease(config, release);
  });

  yield* settleMade(config, scoped);
  yield* moveLanes(config, scoped);
  yield* awaitSiteSignOffs(config, scoped.siteDeploys);

  return yield* settleFiles(
    config,
    Struct.assign(scoped, {
      fileReleases: withoutRefused(scoped.fileReleases, outcomes),
    }),
  );
});

/**
 * Writes a deploy job's summary of what it settled ({@link deploySummary}), nothing where it settled nothing.
 */
const reportDeploys = (configFlag: string, scoped: ReleasePlan, report: DeployReport): Effect.Effect<void, RunnerWriteFailed, Runner> => {
  return Option.match(deploySummary(configFlag, scoped, report), {
    onNone: Function.constant(Effect.void),
    onSome: (summary) => {
      return Runner.use((runner) => {
        return runner.summary(summary);
      });
    },
  });
};

/**
 * The part of the Project's plan in a deploy job's scope, observed and planned afresh and then settled
 * ({@link settleScope}), with the versions of files and the followers of the releases it published.
 */
const settledScope = Effect.fn('settledScope')(function* (loaded: LoadedConfig, event: ReleaseEvent, scope: JobScope) {
  const project = yield* observedPlanOf(loaded, event);
  const scoped = scopedPlan(project.plan, scope);
  const followers = yield* followersOf(project, scoped.approved);

  const files = yield* settleScope(project.config, scoped);

  return {
    files,
    followers,
    scoped,
  };
});

/**
 * The summary of a deploy job that ends with a failure of its own ({@link reportDeploys}): where it cannot be written
 * either (the write fails or dies), its cause is logged and dropped, so the job keeps the cause it ends with.
 */
const reportFailedDeploys = Effect.fn('reportFailedDeploys')(function* (configFlag: string, scoped: ReleasePlan, report: DeployReport) {
  const written = yield* Effect.exit(reportDeploys(configFlag, scoped, report));

  if (Exit.isFailure(written)) {
    yield* Effect.logWarning('deploy_summary_unwritten').pipe(
      Effect.annotateLogs({
        failure: Option.match(Exit.findErrorOption(written), {
          onNone: Function.constant('defect'),
          onSome: Struct.get('_tag'),
        }),
      }),
    );
  }
});

/**
 * What a log names a failure by.
 */
interface Tagged {
  readonly _tag: string;
}

/**
 * Ends the job with the first of the failures of versions of files it went on after, none where there is none; the
 * kinds of the others are logged, since a job ends with one, and its rerun meets them again.
 */
const failWithFirst = <Failure extends Tagged>(failures: readonly Failure[]) => {
  return Array.match(failures, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: ([first, ...others]) => {
      const logged = Effect.forEach(
        others,
        ({ _tag }) => {
          return Effect.logWarning('files_unsettled').pipe(
            Effect.annotateLogs({
              failure: _tag,
            }),
          );
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      return Effect.andThen(logged, Effect.fail(first));
    },
  });
};

/**
 * The `deploy` job of a target × lane: records the rejection a manual run's `reject` input names where it is of the
 * job's target and lane ({@link recordRejectionInput}), observes and plans the Project afresh (its configuration loaded
 * once for both), then runs the `Deploy` steps of the part of the plan in its scope ({@link settleScope}); it ends with
 * its summary of what it recorded and settled, where it did anything, and a job that fails or dies after it recorded a
 * rejection still says so ({@link reportFailedDeploys}), as one that settled some versions of files and failed at
 * others says what it settled ({@link failWithFirst}); a job that is only cut off (cancelled) writes nothing more, and
 * its rerun, which finds the rejection recorded, says it. The reusable workflow runs it inside the target × lane's
 * concurrency group. A dry run does nothing.
 */
export const deployJob = Effect.fn('deployJob')(function* (run: StageRun, scope: JobScope) {
  if (isDryRun(run.event)) {
    return yield* dryRunNotice('deploy');
  }

  const loaded = yield* loadReleaseConfig(run.configFlag);
  const rejection = yield* recordRejectionInput(loaded.config, run, scope);

  const { files, followers, scoped } = yield* settledScope(loaded, run.event, scope).pipe(
    Effect.tapCauseIf(Predicate.not(Cause.hasInterruptsOnly), () => {
      return reportFailedDeploys(run.configFlag, emptyPlan(loaded.config), {
        files: [],
        followers: [],
        rejection,
      });
    }),
  );

  const settled = Struct.assign(scoped, {
    rejectedFiles: files.swept,
    waitingFiles: files.waiting,
  });

  const report = Array.isReadonlyArrayEmpty(files.failures) ? reportDeploys : reportFailedDeploys;

  yield* report(run.configFlag, settled, {
    files: files.published,
    followers,
    rejection,
  });

  yield* failWithFirst(files.failures);
});
