import { NodeRuntime } from '@effect/platform-node';
import { STAGE_ENDPOINT, stateChanges, webSocketRemoteControlLayer } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Layer, Stream } from 'effect';
import { Socket } from 'effect/socket';

/**
 * The Stage on this Mac, over WebSocket.
 */
const connection = webSocketRemoteControlLayer(STAGE_ENDPOINT).pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));

/**
 * Prints the Act and the beat each time the state changes.
 */
const program = Stream.runForEach(stateChanges, ({ act, beat }) => {
  return Console.log(`Act ${act}, beat ${beat.toFixed(1)}`);
});

program.pipe(Effect.provide(connection), NodeRuntime.runMain());
