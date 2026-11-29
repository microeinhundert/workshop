import { Effect, pipe, Schema, String } from 'effect';

/**
 * Writes a value as JSON text.
 */
const jsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * An edit of the camera-dated fixture's text that adds an extended metadata field to its file, as the description page
 * states it.
 */
export const described = Effect.fnUntraced(function* (name: string, value: string) {
  const field = yield* jsonText({
    [name]: {
      value,
    },
  });

  return String.replace('"mime": "image/jpeg"', `"extmetadata": ${field}, "mime": "image/jpeg"`);
});

/**
 * An edit of the camera-dated fixture's text that adds an EXIF field to its file.
 */
export const withExif = Effect.fnUntraced(function* (name: string, value: string) {
  const field = yield* jsonText({
    name,
    value,
  });

  return String.replace('"commonmetadata": [', `"commonmetadata": [${field},`);
});

/**
 * An edit of the camera-dated fixture's text that makes its camera a make and model.
 */
export const madeBy = Effect.fnUntraced(function* (make: string, model: string) {
  const addMake = yield* withExif('Make', make);

  return (text: string) => {
    return pipe(text, String.replace('"value": "Canon EOS R6"', `"value": "${model}"`), addMake);
  };
});
