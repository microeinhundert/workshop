import { NodeRuntime, NodeServices, NodeSocketServer } from '@effect/platform-node';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { Array, Config, Duration, Effect, FileSystem, Function, Match, Schema, Stdio } from 'effect';

import { servedStage, standInState } from '#tests/helpers/playback/stand-in-stage.ts';

/**
 * How the stand-in behaves: as the Stage does, as one whose connections break as a Show is started, without ever
 * answering, or deaf to the polite signal to end.
 */
const Habit = Schema.Literals(['dropping', 'serving', 'silent', 'stubborn']);

/**
 * The file it writes its process id to. Beside it, it writes how the last Show was started.
 */
const PID_FILE = Config.String('STAGE_PID_FILE');

/**
 * Makes what writes down the command a Show is started with.
 */
const startNoter = Effect.gen(function* () {
  const pidFile = yield* PID_FILE;
  const fileSystem = yield* FileSystem.FileSystem;

  return (command: string) => {
    return Effect.orDie(fileSystem.writeFileString(`${pidFile}.start`, command));
  };
});

/**
 * Serves the stage on the port, as the engine does only where the command line asks for Remote Control.
 */
const served = Effect.fnUntraced(function* (isDropping: boolean) {
  const stdio = yield* Stdio.Stdio;
  const switches = yield* stdio.args;

  if (!Array.contains(switches, '-RCWebControlEnable')) {
    return yield* Effect.never;
  }

  const port = yield* Config.Port('STAGE_PORT');

  const version = yield* Config.Int('STAGE_VERSION').pipe(Config.withDefault(STAGE_API_VERSION));
  const noteStart = yield* startNoter;

  const state = yield* standInState({
    isDropping,
    noteStart,
    version,
  });

  const server = yield* NodeSocketServer.makeWebSocket({
    host: '127.0.0.1',
    port,
  });

  return yield* servedStage(state, server);
}, Effect.scoped);

/**
 * Waits for the end of the test, awake, since a process with nothing to wait for would end by itself.
 */
const idle = Effect.forever(Effect.sleep(Duration.seconds(1)));

/**
 * Writes its process id to `STAGE_PID_FILE`, then behaves as `STAGE_HABIT` says until it is ended.
 */
const program = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const pidFile = yield* PID_FILE;
  const habit = yield* Config.schema(Habit, 'STAGE_HABIT');
  const pid = yield* ownProcessId;

  yield* fileSystem.writeFileString(pidFile, `${pid}`);

  return yield* Match.value(habit).pipe(
    Match.when('dropping', () => {
      return served(true);
    }),
    Match.when('serving', () => {
      return served(false);
    }),
    Match.when('silent', Function.constant(idle)),
    Match.when('stubborn', () => {
      return Effect.uninterruptible(served(false));
    }),
    Match.exhaustive,
  );
});

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
