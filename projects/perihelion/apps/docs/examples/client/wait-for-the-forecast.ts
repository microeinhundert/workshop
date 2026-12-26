import { NodeRuntime } from '@effect/platform-node';
import { STAGE_ENDPOINT, stateChanges, webSocketRemoteControlLayer } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Layer, Stream } from 'effect';
import { Socket } from 'effect/socket';

/**
 * The Stage on this Mac, over WebSocket.
 */
const connection = webSocketRemoteControlLayer(STAGE_ENDPOINT).pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));

/**
 * The first state in which the Stage is done looking.
 */
const found = stateChanges.pipe(
  Stream.filter(({ flashForecast }) => {
    return flashForecast !== 'looking';
  }),
  Stream.take(1),
);

/**
 * Prints what the Stage expects of its flashes, `none-held-back` or `some-held-back`.
 */
const program = Stream.runForEach(found, ({ flashForecast }) => {
  return Console.log(flashForecast);
});

program.pipe(Effect.provide(connection), NodeRuntime.runMain());
