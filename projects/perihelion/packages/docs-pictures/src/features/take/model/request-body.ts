import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Option, Predicate, Record, type Schema, Struct } from 'effect';

/**
 * The key under which an entry of a request holds what it sets.
 */
const PARAMETERS = 'Parameters';

/**
 * The parameters of an entry with the picture's own set in them, those of `null` left out.
 */
const adjusted = (value: Schema.Json, parameters: Schema.JsonObject): Schema.Json => {
  if (!isJsonObject(value)) {
    return value;
  }

  return Record.filter(Struct.assign(value, parameters), Predicate.isNotNull);
};

/**
 * The body of a request, with the given parameters set in the `Parameters` of each entry it lists.
 */
export const requestBody = (example: Schema.Json, parameters: Option.Option<Schema.JsonObject>): Schema.Json => {
  if (Option.isNone(parameters)) {
    return example;
  }

  if (isJsonArray(example)) {
    return Array.map(example, (item) => {
      return requestBody(item, parameters);
    });
  }

  if (isJsonObject(example)) {
    return Record.map(example, (item, key) => {
      if (key !== PARAMETERS) {
        return requestBody(item, parameters);
      }

      return adjusted(item, parameters.value);
    });
  }

  return example;
};
