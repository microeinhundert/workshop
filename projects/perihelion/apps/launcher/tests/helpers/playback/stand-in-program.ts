import { NodeRuntime, NodeServices, NodeSocketServer } from '@effect/platform-node';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { Array, Config, Duration, Effect, Function, Match, Schema, Stdio } from 'effect';

import { servedStage, standInState } from '#tests/helpers/playback/stand-in-stage.ts';

/**
 * How the stand-in behaves: as the Stage does, as one that loads for a while first, or deaf to the polite signal to
 * end. One that never serves is the shell that would have started this.
 */
const Habit = Schema.Literals(['serving', 'late', 'stubborn']);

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
 * Behaves as `STAGE_HABIT` says until it is ended. The shell that starts it has written its process id.
 */
const program = Effect.gen(function* () {
  const habit = yield* Config.schema(Habit, 'STAGE_HABIT');

  return yield* Match.value(habit).pipe(
    Match.when('serving', Function.constant(served)),
    Match.when('late', () => {
      return Effect.delay(served, LOADING);
    }),
    Match.when('stubborn', () => {
      return Effect.uninterruptible(served);
    }),
    Match.exhaustive,
  );
});

program.pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
