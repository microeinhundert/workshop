// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { StageProperty } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

/**
 * Writes a JSON value as one line.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * What `get-property` is given: the property of the stage's state to read.
 */
interface PropertyFlags extends ConnectionFlags {
  readonly property: StageProperty;
}

/**
 * Prints a property of the stage's state as one line of JSON.
 */
const getProperty = Effect.fn('getProperty')(function* ({ property, webSocket }: PropertyFlags) {
  const value = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.readProperty(property);
  });

  const line = yield* encodeJson(value).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-property`: prints a property of the stage's state as JSON. The stage's guard answers no other read and
 * refuses every write, so there is no command that writes one.
 */
export const getPropertyCommand = Command.make(
  'get-property',
  {
    property: wordFlag('property', StageProperty.literals).pipe(Flag.withDescription('The property of the stage actor to read: Seconds, View or ControlSource, the only ones the stage answers (get-state prints them all)')),
    webSocket: webSocketFlag,
  },
  getProperty,
).pipe(Command.withDescription('Print one property of the stage’s state as JSON: Seconds, View or ControlSource'));
