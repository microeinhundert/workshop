import type { PropertyAddress, PropertyWrite } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Writes a JSON value as one line.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The flags that name a property of an object.
 */
const PROPERTY_FLAGS = {
  objectPath: Flag.String('object').pipe(Flag.withDescription('The object path, such as /Game/Maps/Stage.Stage:PersistentLevel.SpotCentre.LightComponent0')),
  propertyName: Flag.String('property').pipe(Flag.withDescription('The property’s C++ name, such as Intensity')),
  webSocket: webSocketFlag,
};

/**
 * Prints a property of any object as one line of JSON.
 */
const getProperty = Effect.fn('getProperty')(function* ({ webSocket, ...address }: ConnectionFlags & PropertyAddress) {
  const value = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.readProperty(address);
  });

  const line = yield* encodeJson(value).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-property`: prints a property of any object as JSON.
 */
const getPropertyCommand = Command.make('get-property', PROPERTY_FLAGS, getProperty).pipe(Command.withDescription('Print a property of any object as JSON'));

/**
 * Writes a property of any object.
 */
const setProperty = Effect.fn('setProperty')(function* ({ webSocket, ...write }: ConnectionFlags & PropertyWrite) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.writeProperty(write);
  });
  yield* Console.log(`wrote ${write.objectPath}.${write.propertyName}`);
});

/**
 * `remote set-property`: writes a property of any object.
 */
const setPropertyCommand = Command.make(
  'set-property',
  {
    ...PROPERTY_FLAGS,
    value: Flag.String('value').pipe(Flag.withSchema(Schema.fromJsonString(Schema.Json)), Flag.withMetavar('json'), Flag.withDescription('The value as JSON')),
  },
  setProperty,
).pipe(Command.withDescription('Write a property of any object'));

/**
 * The commands that read and write a property of any object, by its object path.
 */
export const propertyCommands = [getPropertyCommand, setPropertyCommand];
