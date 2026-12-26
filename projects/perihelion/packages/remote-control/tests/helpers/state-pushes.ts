import { Array, Predicate, Record, type Schema } from 'effect';

import { STATE_PUSH_TYPE, STATE_PUSH_WHOLE } from '#src/shared/model/stage-object.ts';

/**
 * How the engine writes a value that is unset or empty.
 */
const EMPTY_FORMS: readonly Schema.Json[] = ['', [], {}];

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
 * A value of the state as a push writes it below the state's own fields: what is unset or empty is left out.
 */
const pushedValue = (value: Schema.Json): Schema.Json => {
  if (isList(value)) {
    return Array.map(value, pushedValue);
  }

  if (!isObject(value)) {
    return value;
  }

  return Record.filter(Record.map(value, pushedValue), (field) => {
    return !Array.contains(EMPTY_FORMS, field);
  });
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
    State: state,
    [STATE_PUSH_WHOLE]: true,
    Type: STATE_PUSH_TYPE,
  };
};

/**
 * The push of the fields of the state that changed, as the stage sends it after the whole one.
 */
export const changesPush = (changes: Schema.JsonObject): Schema.JsonObject => {
  return {
    State: changes,
    [STATE_PUSH_WHOLE]: false,
    Type: STATE_PUSH_TYPE,
  };
};
