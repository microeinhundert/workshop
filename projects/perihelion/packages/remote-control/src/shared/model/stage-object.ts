/**
 * The name of the stage actor in the map, which the Generator gives it (`APerihelionStage`, the one class whose
 * functions Remote Control may call, ADR 0037).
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
export type StageFunction = 'GetState' | 'NextAct' | 'Release' | 'SetFixtures' | 'SetLasers' | 'SetShow' | 'SetTransport' | 'SetTrusses' | 'SetView';

/**
 * The WebSocket message of the stage's own route that starts the push of its state to the connection.
 */
export const SUBSCRIBE_MESSAGE = 'stage.subscribe';

/**
 * The WebSocket message of the stage's own route that ends the push of its state to the connection.
 */
export const UNSUBSCRIBE_MESSAGE = 'stage.unsubscribe';

/**
 * The `Type` of the message the stage pushes its state in: `{"Type": "StageStateChanged", "State": {…}}`.
 */
export const STATE_PUSH_TYPE = 'StageStateChanged';
