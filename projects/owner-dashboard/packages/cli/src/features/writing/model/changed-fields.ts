import { isJsonObject } from '@microeinhundert/effect-kit';
import { Predicate, Record, type Schema } from 'effect';

/**
 * What the tool `db_write` takes for a field that goes away.
 */
const GONE = {
  __delete__: true,
};

/**
 * The fields as the tool takes them for a change. It puts a group of fields into the
 * one that is stored, so a field inside a group goes away only where it is named too.
 */
export const changedFields = (fields: Schema.JsonObject): Schema.JsonObject => {
  return Record.map(fields, (value) => {
    if (Predicate.isNull(value)) {
      return GONE;
    }

    if (isJsonObject(value)) {
      return changedFields(value);
    }

    return value;
  });
};
