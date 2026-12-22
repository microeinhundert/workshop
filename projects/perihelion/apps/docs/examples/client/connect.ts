import { NodeRuntime } from '@effect/platform-node';
import { httpRemoteControlLayer, STAGE_ENDPOINT, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

/**
 * The Stage on this Mac, over HTTP.
 */
const stage = StageRemote.layerNoDeps.pipe(Layer.provide(httpRemoteControlLayer(STAGE_ENDPOINT)), Layer.provide(FetchHttpClient.layer));

/**
 * Jumps to the next Act and prints which one plays.
 */
const program = Effect.gen(function* () {
  const stageRemote = yield* StageRemote;

  yield* stageRemote.nextAct;

  const { act } = yield* stageRemote.state;

  yield* Console.log(`Act ${act} plays.`);
});

program.pipe(Effect.provide(stage), NodeRuntime.runMain());
