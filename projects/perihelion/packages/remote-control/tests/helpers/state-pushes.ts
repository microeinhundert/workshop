import { Array, Predicate, Record, type Schema } from 'effect';

import { STATE_PUSH_TYPE } from '#src/shared/model/stage-object.ts';
import { UNSAID_CHANNELS } from '#tests/helpers/reported-screens.ts';

/**
 * What a push leaves out below the state's own fields, as `GetState` writes it: an empty name or list, an unset
 * optional value, and a channel without values, phaser and swing.
 */
const LEFT_OUT: readonly Schema.Json[] = ['', [], {}, ...UNSAID_CHANNELS];

/**
 * Whether a value is a list.
 */
const isList = (value: Schema.Json): value is Schema.JsonArray => {
  return Array.isArray(value);
};

/**
 * Whether a value is an object.
 */
const isObject = (value: Schema.Json): value is Schema.JsonObject => {
  return Predicate.isObject(value);
};

/**
 * A value of the state as a push writes it below the state's own fields.
 */
const pushedValue = (value: Schema.Json): Schema.Json => {
  if (isList(value)) {
    return Array.map(value, pushedValue);
  }

  if (!isObject(value)) {
    return value;
  }

  const given = Record.filter(value, (field) => {
    return !Array.contains(LEFT_OUT, field);
  });

  return Record.map(given, pushedValue);
};

/**
 * A state of `GetState` as a push writes it: every field of its own, also an empty one, and nothing empty within them.
 */
export const pushedForm = (state: Schema.JsonObject): Schema.JsonObject => {
  return Record.map(state, pushedValue);
};

/**
 * The push of a whole state, as the stage sends it to a connection that subscribed.
 */
export const wholePush = (state: Schema.JsonObject): Schema.JsonObject => {
  return {
    Extent: 'Whole',
    State: state,
    Type: STATE_PUSH_TYPE,
  };
};

/**
 * The push of the fields of the state that changed, as the stage sends it after the whole one.
 */
export const changesPush = (changes: Schema.JsonObject): Schema.JsonObject => {
  return {
    Extent: 'Changes',
    State: changes,
    Type: STATE_PUSH_TYPE,
  };
};
