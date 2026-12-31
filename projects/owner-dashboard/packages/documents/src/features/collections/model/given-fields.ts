import { isJsonObject } from '@microeinhundert/effect-kit';
import { Predicate, Record, type Schema } from 'effect';

/**
 * The fields that have a value, inside a group of fields too. A session writes `null` for one that is to go away.
 */
export const givenFields = (fields: Schema.JsonObject): Schema.JsonObject => {
  return Record.map(Record.filter(fields, Predicate.isNotNull), (value) => {
    if (isJsonObject(value)) {
      return givenFields(value);
    }

    return value;
  });
};
