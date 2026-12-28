import { isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Option, pipe, Predicate, Record, Schema } from 'effect';

import { isRaisedRange } from '#src/features/check/model/range-raises.ts';

/**
 * The manifest fields whose versions may be raised without a changeset: what the package brings along or is built with.
 * `peerDependencies` is not one of them, since its ranges ask something of who installs the package.
 */
const RAISED_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'];

/**
 * A JSON object's text as an object, and back as one text whatever its spacing, its keys in the order they are written;
 * none for a text that is no JSON object.
 */
const ObjectTextSchema = Schema.fromJsonString(Schema.JsonObject);

/**
 * The object of a manifest's text.
 */
const decodeObject = Schema.decodeOption(ObjectTextSchema);

/**
 * The text of a manifest's object.
 */
const encodeObject = Schema.encodeOption(ObjectTextSchema);

/**
 * A dependency's value with its raise taken back: the old one where the new one only raises its versions, else itself.
 */
const takenBack = (before: Schema.Json | undefined, after: Schema.Json) => {
  if (Predicate.isString(before) && Predicate.isString(after) && isRaisedRange(before, after)) {
    return before;
  }

  return after;
};

/**
 * A field of dependencies with every raise since the old one taken back.
 */
const fieldTakenBack = (before: Schema.JsonObject, after: Schema.JsonObject): Schema.JsonObject => {
  return Record.map(after, (range, name) => {
    return takenBack(before[name], range);
  });
};

/**
 * A manifest's fields with every raise since the old ones taken back.
 */
const withRaisesTakenBack = (before: Schema.JsonObject, after: Schema.JsonObject): Schema.JsonObject => {
  return Record.map(after, (value, field) => {
    const old = before[field];

    if (!Array.contains(RAISED_FIELDS, field) || !isJsonObject(old) || !isJsonObject(value)) {
      return value;
    }

    return fieldTakenBack(old, value);
  });
};

/**
 * Whether a manifest's change only raises versions of dependencies it already names, each in the field it was in: with
 * the raises taken back it is the old manifest again, the order of its keys included, which decides what `exports`
 * gives. A text that is no JSON object never does.
 */
export const raisesOnlyDependencies = (before: string, after: string) => {
  return Option.exists(Option.all([decodeObject(before), decodeObject(after)]), ([old, current]) => {
    const texts = Option.all([encodeObject(old), encodeObject(current), pipe(withRaisesTakenBack(old, current), encodeObject)]);

    return Option.exists(texts, ([oldText, currentText, takenBackText]) => {
      return currentText !== oldText && takenBackText === oldText;
    });
  });
};
