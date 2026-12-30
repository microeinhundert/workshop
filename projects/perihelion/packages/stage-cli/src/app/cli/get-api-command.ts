// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { StageApi } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Writes what the stage's API is as one line of JSON.
 */
const encodeApi = Schema.encodeEffect(Schema.fromJsonString(StageApi));

/**
 * Prints what the stage's API is, its version and its own
 * WebSocket messages, as one line of JSON in the client's words.
 */
const getApi = Effect.fn('getApi')(function* ({ webSocket }: ConnectionFlags) {
  const api = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.api;
  });

  const line = yield* encodeApi(api).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-api`: prints what the stage's API is as JSON.
 */
export const getApiCommand = Command.make(
  'get-api',
  {
    webSocket: webSocketFlag,
  },
  getApi,
).pipe(Command.withDescription('Print the stage’s API as JSON: its version, which a client compares with the one it was built for, and the stage’s own WebSocket messages'));
