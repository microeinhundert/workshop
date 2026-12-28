import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { InstallState } from '@microeinhundert/updates';
import { Array, Effect, FileSystem, Function, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { runLauncher } from '#src/app/lib/launcher-program.ts';
import { ThisLauncher } from '#src/features/launcher-update/model/this-launcher.ts';
import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { consentedReportsLayer } from '#src/features/reports/lib/consented-reports.ts';
import { sentryReportServiceLayer } from '#src/features/reports/lib/sentry-report-service.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { type FakeShell, fakeShell } from '#tests/helpers/fake-shell.ts';
import { countIn, recordedSentry, SENTRY_ADDRESS, tracesIn } from '#tests/helpers/recorded-sentry.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { doneOnce } from '#tests/helpers/running-launcher.ts';
import { buildOf } from '#tests/helpers/server-build.ts';
import { PRIVATE_LAUNCHER, stillUpdateLayer } from '#tests/helpers/this-launcher.ts';
import { LAUNCHER_MACHINE } from '#tests/helpers/whole-launcher-app.ts';

/**
 * Runs a Launcher whose person agreed to the reports or not, lets something happen once its page is there and quits it:
 * gives its log and what was sent.
 */
const reportsOf = Effect.fnUntraced(function* (areSent: boolean, happen: (electron: FakeShell) => void, addedLayer: Layer.Layer<never> = Layer.empty) {
  const fileSystem = yield* FileSystem.FileSystem;

  const folder = yield* temporaryDirectory({
    'reports.json': areSent ? '{"areSent":true}' : '{"areSent":false}',
  });

  const electron = fakeShell(true);
  const { clientLayer, sent } = yield* recordedSentry;

  const launcher = runLauncher(electron.shell, {
    build: buildOf({}),
    clientFolder: folder,
    reports: consentedReportsLayer(
      sentryReportServiceLayer({
        address: SENTRY_ADDRESS,
        environment: 'development',
        names: thisMachine,
        version: '0.1.0',
      }),
    ).pipe(Layer.provide([clientLayer, SecureRandom.layerWebCrypto])),
    services: Layer.mergeAll(stillStageLayer(InstallState.cases.Checking.make({})), stillUpdateLayer(), addedLayer),
  });

  /**
   * Waits for the page, lets it happen and quits.
   */
  const used = Effect.gen(function* () {
    yield* doneOnce(electron, 'loaded launcher://app/');
    happen(electron);
    electron.quit();
  });

  yield* Effect.forkScoped(used);
  yield* launcher.pipe(Effect.provideService(LauncherFolder, folder), Effect.provideService(ThisLauncher, PRIVATE_LAUNCHER), Effect.exit);

  return {
    log: yield* fileSystem.readFileString(`${folder}/launcher.log`),
    sent: yield* sent,
  };
});

/**
 * Something that goes wrong outside every Effect, and how the log and a report name it.
 */
interface Fault {
  readonly happen: (electron: FakeShell) => void;
  readonly logged: string;
  readonly name: string;
  readonly reported: string;
}

/**
 * Everything that goes wrong outside every Effect.
 */
const FAULTS: readonly Fault[] = [
  {
    happen: ({ tellOfApp }) => {
      tellOfApp(
        'render-process-gone',
        {},
        {},
        {
          exitCode: 5,
          reason: 'crashed',
        },
      );
    },
    logged: 'launcher_process_gone',
    name: 'the end of the page',
    reported: 'The process page ended: crashed.',
  },
  {
    happen: ({ tellOfApp }) => {
      tellOfApp(
        'child-process-gone',
        {},
        {
          exitCode: 9,
          reason: 'killed',
          type: 'GPU',
        },
      );
    },
    logged: 'launcher_process_gone',
    name: 'the end of a helper',
    reported: 'The process GPU ended: killed.',
  },
  {
    happen: ({ tellOfProcess }) => {
      tellOfProcess('uncaughtExceptionMonitor', new Error('a lamp burst'));
    },
    logged: 'launcher_error_uncaught',
    name: 'an error nobody caught',
    reported: 'a lamp burst',
  },
  {
    happen: ({ tellOfProcess }) => {
      tellOfProcess('unhandledRejection', new Error('a wire broke'));
    },
    logged: 'launcher_error_uncaught',
    name: 'a rejection nobody caught',
    reported: 'a wire broke',
  },
];

// The live clock, so that the waits for what the Launcher does beside the test run on.
layer(LAUNCHER_MACHINE, {
  excludeTestServices: true,
})('the reports of runLauncher', (it) => {
  it.effect.each(FAULTS)('hold $name once, which the log has too', ({ happen, logged, reported }) => {
    return Effect.gen(function* () {
      const { log, sent } = yield* reportsOf(true, happen);

      assert.include(log, logged);
      assert.strictEqual(countIn(sent, `"value":"${reported}"`), 1);
      assert.strictEqual(countIn(sent, '"type":"event"'), 1);
      assert.include(sent, `"body":"${logged}"`);
    });
  });

  it.effect.each(FAULTS)('leave out $name without a yes, which the log has all the same', ({ happen, logged }) => {
    return Effect.gen(function* () {
      const { log, sent } = yield* reportsOf(false, happen);

      assert.include(log, logged);
      assert.strictEqual(sent, '');
    });
  });

  it.effect('hold the crash that brings the Launcher down once', () => {
    return Effect.gen(function* () {
      const { log, sent } = yield* reportsOf(true, Function.constVoid, Layer.effectDiscard(Effect.addFinalizer(Function.constant(Effect.die('a lamp burst')))));

      assert.include(log, 'launcher_crashed');
      assert.strictEqual(countIn(sent, '"type":"event"'), 1);
      assert.include(sent, 'a lamp burst');
    });
  });

  it.effect('hold the trace of the opening alone, and no process that has done its work', () => {
    return Effect.gen(function* () {
      const { log, sent } = yield* reportsOf(true, ({ tellOfApp }) => {
        tellOfApp(
          'child-process-gone',
          {},
          {
            exitCode: 0,
            reason: 'clean-exit',
            type: 'Utility',
          },
        );
      });

      assert.deepStrictEqual(tracesIn(sent), Array.of('launcher.open'));
      assert.notInclude(log, 'launcher_process_gone');
      assert.strictEqual(countIn(sent, '"type":"event"'), 0);
    });
  });
});
