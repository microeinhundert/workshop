import { Schema } from 'effect';

/**
 * The name of the stage actor in the map, which the Generator gives it
 * (`APerihelionStage`, the one class whose functions Remote Control may call, ADR 0037).
 */
export const STAGE_ACTOR_NAME = 'PerihelionStage';

/**
 * The object path of the stage actor: the map's package and name, its persistent level and the actor's name.
 */
export const STAGE_OBJECT_PATH = `/Game/Maps/Stage.Stage:PersistentLevel.${STAGE_ACTOR_NAME}`;

/**
 * The name of the one parameter every command function of the stage actor takes, the command's structure.
 */
export const COMMAND_PARAMETER = 'Command';

/**
 * The functions of the stage actor that Remote Control calls, by their C++ names.
 */
export type StageFunction =
  | 'GetApi'
  | 'GetFlashesLeftOut'
  | 'GetState'
  | 'LoadShow'
  | 'LoadTrack'
  | 'NextAct'
  | 'Release'
  | 'RemoveColorPresets'
  | 'RemoveScreenDrawings'
  | 'RemoveScreenPresets'
  | 'SetColorPresets'
  | 'SetFixtures'
  | 'SetFlashes'
  | 'SetLasers'
  | 'SetPixelLines'
  | 'SetScreenDrawings'
  | 'SetScreenPresets'
  | 'SetScreens'
  | 'SetShow'
  | 'SetStrobes'
  | 'SetTransport'
  | 'SetTrusses'
  | 'SetView'
  | 'SkipOpening'
  | 'StartShow'
  | 'UnloadTrack';

/**
 * The properties of the stage actor Remote Control reads, by their C++ names: the stage's state, which its guard lets
 * through (every other read, and every write, it refuses with 403).
 */
export const StageProperty = Schema.Literals(['Seconds', 'View', 'ControlSource']);

/**
 * A property of the stage actor Remote Control reads.
 */
export type StageProperty = typeof StageProperty.Type;

/**
 * The WebSocket message of the stage's own route that starts the push of its state to the connection.
 */
export const SUBSCRIBE_MESSAGE = 'stage.subscribe';

/**
 * The WebSocket message of the stage's own route that ends the push of its state to the connection.
 */
export const UNSUBSCRIBE_MESSAGE = 'stage.unsubscribe';

/**
 * The WebSocket message of the stage's own route that carries a call of `SetScreenDrawings`,
 * with the parameters of an `http` message. Remote Control answers an `http` message at
 * once, and the stage has the drawings to build first, so it refuses the call in one.
 */
export const STORE_DRAWINGS_MESSAGE = 'stage.setScreenDrawings';

/**
 * The `Type` of the message the stage pushes its state in:
 * `{"Type": "StageStateChanged", "Extent": "Whole", "State": {…}}`.
 */
export const STATE_PUSH_TYPE = 'StageStateChanged';
