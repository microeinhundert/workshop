import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Function, Predicate, Record, Schema, SchemaTransformation, String } from 'effect';

/**
 * Whether nothing is in an object but the flag of a channel, which
 * says how its values are laid out and nothing where it has none.
 */
const isUnsaid = (value: Schema.JsonObject) => {
  return Record.every(value, (_field, name) => {
    return name === 'bIsStepped';
  });
};

/**
 * Whether a value is how the stage writes a field that was left
 * out: an empty text, list or object, or a channel without values.
 */
const isLeftOut = (value: Schema.Json) => {
  if (isJsonArray(value)) {
    return Array.isReadonlyArrayEmpty(value);
  }

  if (isJsonObject(value)) {
    return isUnsaid(value);
  }

  return Predicate.isString(value) && String.isEmpty(value);
};

/**
 * Whether a field is a phaser or a swing nobody runs, which has no steps.
 */
const isUnrun = (value: Schema.Json, name: string) => {
  return Array.contains(['Phaser', 'Swing'], name) && !Predicate.hasProperty(value, 'Steps');
};

/**
 * Whether a field says nothing a command gives.
 */
const isSilent = (value: Schema.Json, name: string) => {
  return isLeftOut(value) || isUnrun(value, name);
};

/**
 * The fields of an object that say something. A colour that follows a preset is written
 * with its channels at zero beside the preset's name, which say nothing either.
 */
const spokenFields = (fields: Schema.JsonObject): Schema.JsonObject => {
  const spoken = Record.filter(fields, (value, name) => {
    return !isSilent(value, name);
  });

  if (!Record.has(spoken, 'Preset')) {
    return spoken;
  }

  return Record.filter(spoken, (_value, name) => {
    return !Array.contains(['B', 'G', 'R'], name);
  });
};

/**
 * What the stage reports as a command would give it: without what stands for a field left out.
 */
const spokenOnly = (value: Schema.Json): Schema.Json => {
  if (isJsonArray(value)) {
    return Array.map(value, spokenOnly);
  }

  if (isJsonObject(value)) {
    return spokenFields(Record.map(value, spokenOnly));
  }

  return value;
};

/**
 * A part of the state, or an answer, as the stage reports it, such as the screens' content or the
 * Track, read by a schema whose fields may be left out. The stage writes every field, also one that has
 * nothing to say (`"Preset": ""`, `"Layers": []`, a phaser without steps), which such a schema refuses.
 */
export const reported = <Value, Encoded>(command: Schema.Codec<Value, Encoded>) => {
  return Schema.Json.pipe(
    Schema.decodeTo(
      Schema.Json,
      SchemaTransformation.transform({
        decode: spokenOnly,
        encode: Function.identity,
      }),
    ),
    Schema.decodeTo(
      command,
      SchemaTransformation.passthrough({
        strict: false,
      }),
    ),
  );
};
