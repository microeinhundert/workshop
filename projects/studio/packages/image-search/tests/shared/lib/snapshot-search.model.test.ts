import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ model, from this test's folder (tests/shared/lib).
 */
const MODELS = ['..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the largest configuration explores about 1 600 distinct states in a second,
 * longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * A configuration of the paging model that the code keeps: what it bounds and the properties it checks.
 */
interface HeldConfiguration {
  readonly configuration: string;
  readonly title: string;
}

/**
 * A configuration that pins a duplicate the design accepts, and the invariant it breaks.
 */
interface AcceptedDuplicate {
  readonly configuration: string;
  readonly invariant: string;
  readonly title: string;
}

/**
 * The exit code and output of `everystate` on the paging model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'SnapshotPaging.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer)('The snapshot paging model', (it) => {
  it.effect.each<HeldConfiguration>([
    {
      configuration: 'SnapshotPaging.cfg',
      title: 'two providers that fail transiently or for good skip no photograph and reach the end',
    },
    {
      configuration: 'SnapshotPagingPageSize1.cfg',
      title: 'pages of one photograph skip none and reach the end',
    },
    {
      configuration: 'SnapshotPagingThree.cfg',
      title: 'three providers that list one photograph skip none and reach the end',
    },
    {
      configuration: 'SnapshotPagingMisaligned.cfg',
      title: 'a photograph listed on different page indexes is not skipped',
    },
    {
      configuration: 'SnapshotPagingNoTransient.cfg',
      title: 'without transient failures no photograph is shown twice and a shared one is merged once',
    },
    {
      configuration: 'SnapshotPagingNoTransientPageSize1.cfg',
      title: 'without transient failures pages of one photograph repeat none and merge a shared one once',
    },
    {
      configuration: 'SnapshotPagingNoTransientThree.cfg',
      title: 'without transient failures three providers repeat none and merge a shared one once',
    },
    {
      configuration: 'SnapshotPagingNoTransientMisaligned.cfg',
      title: 'without transient failures a photograph only one provider lists is never shown twice on misaligned pages',
    },
  ])(
    '$title',
    ({ configuration }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect.each<AcceptedDuplicate>([
    {
      configuration: 'SnapshotPagingDuplicateAfterFailure.cfg',
      invariant: 'NoRepeat',
      title: 'a provider that fails transiently shows the photographs of its round again on a later page',
    },
    {
      configuration: 'SnapshotPagingDuplicateAcrossPages.cfg',
      invariant: 'MergedOnce',
      title: 'a photograph two providers list on different page indexes is shown twice',
    },
  ])(
    '$title',
    ({ configuration, invariant }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, `Invariant ${invariant} is violated`);
      });
    },
    CHECK_TIMEOUT,
  );
});
