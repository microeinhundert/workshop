import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ model, from this test's folder (tests/features/steps/lib).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the design's configuration explores about 1 240 000 distinct states in a minute
 * or two, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.minutes(5));

/**
 * The exit code and output of `everystate` on the step protocol's model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-workers', 'auto', '-config', path.join(models, configuration), path.join(models, 'ReleaseSteps.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

/**
 * A configuration that switches one design choice off, or drops the assumption, and the promise it breaks.
 */
interface BrokenVariant {
  readonly configuration: string;
  readonly exitCode: number;
  readonly report: string;
  readonly title: string;
}

layer(NodeServices.layer)('The step protocol model', (it) => {
  it.effect(
    'every reachable state of the design keeps its promises, and releases converge, while no rejection is recorded between the publish guard and the stage',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('ReleaseSteps.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect.each<BrokenVariant>([
    {
      configuration: 'ReleaseStepsRebuild.cfg',
      exitCode: 12,
      report: 'Invariant OneContentPerVersion is violated',
      title: 'a rebuild with another digest stages other contents for a version npm freed',
    },
    {
      configuration: 'ReleaseStepsRebuildLiveness.cfg',
      exitCode: 13,
      report: 'Temporal property ReleasesConverge was violated',
      title: 'a rebuild with another digest never finishes a version another run staged',
    },
    {
      configuration: 'ReleaseStepsUnserialized.cfg',
      exitCode: 12,
      report: 'Invariant OneReleasePerTag is violated',
      title: 'release jobs outside the release group each draft a GitHub Release on one tag',
    },
    {
      configuration: 'ReleaseStepsUnguarded.cfg',
      exitCode: 12,
      report: 'Invariant RejectedNeverDeployed is violated',
      title: 'a publish without the guard stages a rejected version again',
    },
    {
      configuration: 'ReleaseStepsNoSweep.cfg',
      exitCode: 13,
      report: 'Temporal property ReleasesConverge was violated',
      title: 'without the sweep a draft made after a rejection was recorded stays for ever',
    },
    {
      configuration: 'ReleaseStepsStageGap.cfg',
      exitCode: 12,
      report: 'Invariant RejectedNeverDeployed is violated',
      title: 'the residual: a rejection recorded between the guard’s read and the stage lets the rejected version be staged again',
    },
    {
      configuration: 'ReleaseStepsRejectedStatus.cfg',
      exitCode: 12,
      report: 'Invariant RejectionIsNewestStatus is violated',
      title: 'the limit: a rejection recorded between the deploy job’s second read and its `pending` status is not the Deployment’s newest status',
    },
  ])(
    '$title ($configuration)',
    ({ configuration, exitCode, report }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, exitCode, run.stdout);
        assert.include(run.stdout, report);
      });
    },
    CHECK_TIMEOUT,
  );
});
