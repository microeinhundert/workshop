// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { LookupTable, provideBuilt } from '@microeinhundert/effect-kit';
import {
  type FlashForecast,
  httpRemoteControlLayer,
  type RemoteAnswerUnreadable,
  type RemoteCallRefused,
  type RemoteCommandInvalid,
  type RemoteCommandRefused,
  type RemoteControlUnreachable,
  type RemoteEndpoint,
  type StageAnswer,
  StageEndpoint,
  StageRemote,
  StageState,
  type StageVersionUnsupported,
  webSocketRemoteControlLayer,
} from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Layer, Schema } from 'effect';
import { Flag } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';
import { Socket } from 'effect/socket';

import { RemoteRequestFailed } from '#src/features/remote/model/remote-failures.ts';

/**
 * Writes the stage's state as one line of JSON.
 */
const encodeState = Schema.encodeEffect(Schema.fromJsonString(StageState));

/**
 * The flag every subcommand takes that picks the connection it goes over.
 */
export const webSocketFlag = Flag.Boolean('websocket').pipe(Flag.withDefault(false), Flag.withDescription('Go over the WebSocket server on 30020 instead of HTTP on 30010'));

/**
 * What every subcommand is given: whether it goes over WebSocket.
 */
export interface ConnectionFlags {
  readonly webSocket: boolean;
}

/**
 * A failure of the stage's client: nothing listened, a refusal of the call or of a field of its command, an unreadable
 * answer, a command the stage cannot take or a stage of another version.
 */
type ClientFailure = RemoteAnswerUnreadable | RemoteCallRefused | RemoteCommandInvalid | RemoteCommandRefused | RemoteControlUnreachable | StageVersionUnsupported;

/**
 * The connection over WebSocket to the endpoint: its requests and the messages it pushes.
 */
const webSocketTo = (endpoint: RemoteEndpoint) => {
  return webSocketRemoteControlLayer(endpoint).pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));
};

/**
 * The connection over WebSocket to the endpoint of {@link StageEndpoint}, for what only it carries: the pushes.
 */
export const webSocketConnection = Layer.unwrap(
  Effect.gen(function* () {
    const stageEndpoint = yield* StageEndpoint;

    return webSocketTo(stageEndpoint);
  }),
);

/**
 * The connection `--websocket` picks to the endpoint, HTTP or WebSocket.
 */
const connectionTo = (endpoint: RemoteEndpoint, webSocket: boolean) => {
  if (webSocket) {
    return webSocketTo(endpoint);
  }

  return httpRemoteControlLayer(endpoint).pipe(Layer.provide(FetchHttpClient.layer));
};

/**
 * The connection `--websocket` picks, to the endpoint of {@link StageEndpoint}.
 */
export const stageConnection = (webSocket: boolean) => {
  return Layer.unwrap(
    Effect.gen(function* () {
      const stageEndpoint = yield* StageEndpoint;

      return connectionTo(stageEndpoint, webSocket);
    }),
  );
};

/**
 * The stage remote over the connection `--websocket` picks.
 */
const stageRemoteOver = (webSocket: boolean) => {
  return StageRemote.layerNoDeps.pipe(Layer.provide(stageConnection(webSocket)));
};

/**
 * The failure the command line prints for a failure of the client, with the client's message.
 */
export const requestFailed = (failure: ClientFailure) => {
  return RemoteRequestFailed.make({
    message: failure.message,
  });
};

/**
 * Runs an operation of the stage remote over the connection `--websocket` picks, a failure of the client turned into
 * `RemoteRequestFailed`, whose message the command line prints.
 */
export const onStage = <Value>(webSocket: boolean, operation: (stageRemote: StageRemote['Service']) => Effect.Effect<Value, ClientFailure>) => {
  return StageRemote.use(operation).pipe(provideBuilt(stageRemoteOver(webSocket)), Effect.mapError(requestFailed));
};

/**
 * Prints the stage's state as one line of JSON in the client's words.
 */
export const printState = Effect.fn('printState')(function* (state: StageState) {
  const line = yield* encodeState(state).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * What a person reads of each forecast of the room's flashes: nothing where every flash passes.
 */
const FORECAST_LINES = LookupTable.make<FlashForecast, readonly string[]>({
  looking: ['the stage is still looking whether its limit on flicker leaves out a flash of the room: watch prints what it finds, and get-state does in a moment'],
  'none-held-back': [],
  'some-held-back': ['in the next five seconds the stage leaves out some of the room’s flashes, to keep to its limit on flicker (get-state counts them)'],
});

/**
 * Prints that lights were programmed, by their name, and what the
 * stage expects of its limit on flicker where a flash may be left out.
 */
export const printProgrammed = Effect.fn('printProgrammed')(function* (what: string, { flashForecast }: StageAnswer) {
  yield* Console.log(`programmed the ${what}`);
  yield* Effect.forEach(
    FORECAST_LINES.entries[flashForecast],
    (line) => {
      return Console.log(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
