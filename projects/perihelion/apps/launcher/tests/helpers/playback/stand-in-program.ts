import { NodeRuntime, NodeServices, NodeSocketServer } from '@effect/platform-node';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { Array, Config, Duration, Effect, FileSystem, Function, Match, Schema, Stdio } from 'effect';

import { servedStage, standInState } from '#tests/helpers/playback/stand-in-stage.ts';

/**
 * How the stand-in behaves: as the Stage does, as one that loads for a while first, without ever answering, or deaf to
 * the polite signal to end. Two of them end by themselves before they run: with a fault, or as where a person closes
 * the Stage's own window while it loads.
 */
const Habit = Schema.Literals(['serving', 'late', 'silent', 'stubborn', 'crashing', 'closing']);

/**
 * How long a late stand-in is there before it listens.
 */
const LOADING = Duration.seconds(1);

/**
 * Serves the stage on the port, as the engine does only where the command line asks for Remote Control.
 */
const served = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const switches = yield* stdio.args;

  if (!Array.contains(switches, '-RCWebControlEnable')) {
    return yield* Effect.never;
  }

  const port = yield* Config.Port('STAGE_PORT');
  const version = yield* Config.Int('STAGE_VERSION').pipe(Config.withDefault(STAGE_API_VERSION));
  const state = yield* standInState(version);

  const server = yield* NodeSocketServer.makeWebSocket({
    host: '127.0.0.1',
    port,
  });

  return yield* servedStage(state, server);
}).pipe(Effect.scoped);

/**
 * Waits for the end of the test, awake, since a process with nothing to wait for would end by itself.
 */
const idle = Effect.forever(Effect.sleep(Duration.seconds(1)));

/**
 * Writes its process id to `STAGE_PID_FILE`, then behaves as `STAGE_HABIT` says until it is ended.
 */
const program = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const pidFile = yield* Config.String('STAGE_PID_FILE');
  const habit = yield* Config.schema(Habit, 'STAGE_HABIT');
  const pid = yield* ownProcessId;

  yield* fileSystem.writeFileString(pidFile, `${pid}`);

  return yield* Match.value(habit).pipe(
    Match.when('serving', Function.constant(served)),
    Match.when('late', () => {
      return Effect.delay(served, LOADING);
    }),
    Match.when('silent', Function.constant(idle)),
    Match.when('stubborn', () => {
      return Effect.uninterruptible(served);
    }),
    Match.when('crashing', () => {
      return Effect.die('The stand-in crashes before it runs.');
    }),
    Match.when('closing', Function.constant(Effect.void)),
    Match.exhaustive,
  );
});

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
