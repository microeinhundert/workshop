import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { packagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import type { RemoteEndpoint } from '@microeinhundert/perihelion-remote-control';
import { printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { UpdateState, type VersionInstall, VersionNumber } from '@microeinhundert/updates';
import { INSTALL_PLATFORM, nextVersion, statesToEnd, updatesToReady } from '@microeinhundert/updates/testing';
import { Array, Duration, Effect, Fiber, FileSystem, Layer, Option, Path, Stream, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { freshLauncher, offer, opened } from '#tests/helpers/install-runs.ts';
import { CASE_TIMEOUT, controlAt, freePort, type StandInHabit, standInScript } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * The Version that was installed before there was a history, as today's Launcher leaves it.
 */
const FIRST = VersionNumber.make('1.0.0');

/**
 * The newer Version, whose start goes as a test says.
 */
const NEWER = VersionNumber.make('1.1.0');

/**
 * A stand-in for the Stage as it is offered: how it behaves, where it answers, and its Version.
 */
interface OfferedStandIn {
  readonly habit: StandInHabit;
  readonly port: number;
  readonly version: VersionNumber;
}

/**
 * A packaged stand-in for the Stage, and where it answers.
 */
const packagedStandIn = Effect.fnUntraced(function* ({ habit, port, version }: OfferedStandIn) {
  const { endpoint, script } = yield* standInScript({
    habit,
    port,
  });

  return {
    endpoint,
    stage: yield* packagedStage({
      program: script,
      version,
    }),
  };
});

/**
 * A launcher with a Stage that serves, installed before there was a history,
 * and a newer one of this habit that is ready, at the same port. It is closed.
 */
const readyLauncher = Effect.fnUntraced(function* (habit: StandInHabit) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const launcher = yield* freshLauncher;
  const port = yield* freePort;

  const first = yield* packagedStandIn({
    habit: 'serving',
    port,
    version: FIRST,
  });

  const newer = yield* packagedStandIn({
    habit,
    port,
    version: NEWER,
  });

  yield* offer(launcher, first.stage);
  yield* opened(launcher, statesToEnd);
  const hasHistory = yield* fileSystem.exists(path.join(launcher.folder, 'stage', 'history.json'));

  yield* offer(launcher, newer.stage);
  yield* opened(launcher, updatesToReady);

  return {
    endpoint: newer.endpoint,
    hasHistory,
    launcher,
  };
});

/**
 * Starts the installed Stage once as the button does, until it
 * runs or is lost, and closes it: every state on the way there.
 */
const startedOnce = Effect.fnUntraced(function* (endpoint: RemoteEndpoint, { starter }: VersionInstall) {
  const stageControl = yield* controlAt(endpoint);

  const seen = yield* stageControl.changes.pipe(
    Stream.takeUntil(StageRun.isAnyOf(['Running', 'Lost'])),
    Stream.runCollect,
    Effect.forkScoped({
      startImmediately: true,
    }),
  );

  yield* stageControl.startGiven(Effect.flatMap(starter, Effect.fromOption));
  const states = yield* Fiber.join(seen);
  yield* stageControl.stop;

  return Array.dedupe(Array.map(states, Struct.get('_tag')));
}, Effect.scoped);

/**
 * What an installation shows of a newer Version now, and which Version starts next.
 */
const standing = Effect.fnUntraced(function* (install: VersionInstall) {
  const next = yield* nextVersion(install);

  return {
    next: Option.map(next, Struct.get('version')),
    update: yield* Stream.runHead(install.updates),
  };
});

// A test console per case, so each reads only what its own Launcher logged.
layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('A newer Stage that does not start', (it) => {
  it.effect(
    'is set aside where it crashes, and the same start runs the one before it',
    () => {
      return Effect.gen(function* () {
        const { endpoint, hasHistory, launcher } = yield* readyLauncher('crashing');

        const { logLines, value } = yield* printedBy(
          opened(
            launcher,
            Effect.fnUntraced(function* (install) {
              yield* statesToEnd(install);
              const states = yield* startedOnce(endpoint, install);
              const { next, update } = yield* standing(install);

              return {
                next,
                states,
                update,
              };
            }),
          ),
        );

        assert.isFalse(hasHistory);
        assert.deepStrictEqual(value.states, ['Stopped', 'Starting', 'Running']);
        assertSome(value.next, FIRST);
        assertSome(
          value.update,
          UpdateState.cases.SetAside.make({
            inUse: FIRST,
            version: NEWER,
          }),
        );
        assert.deepInclude(logLines, {
          annotations: {
            version: NEWER,
          },
          message: 'stage_refused',
        });
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );

  it.effect(
    'is kept where its window is closed while it loads, and set aside where that happens again',
    () => {
      return Effect.gen(function* () {
        const { endpoint, launcher } = yield* readyLauncher('closing');

        const { once, states, twice } = yield* opened(
          launcher,
          Effect.fnUntraced(function* (install) {
            yield* statesToEnd(install);
            const first = yield* startedOnce(endpoint, install);
            const afterOnce = yield* standing(install);

            yield* startedOnce(endpoint, install);

            return {
              once: afterOnce,
              states: first,
              twice: yield* standing(install),
            };
          }),
        );

        assert.deepStrictEqual(states, ['Stopped', 'Starting', 'Lost']);
        assertSome(once.next, NEWER);
        assert.isFalse(Option.exists(once.update, UpdateState.guards.SetAside));
        assertSome(twice.next, FIRST);
        assert.isTrue(Option.exists(twice.update, UpdateState.guards.SetAside));
      });
    },
    Duration.toMillis(CASE_TIMEOUT),
  );
});
