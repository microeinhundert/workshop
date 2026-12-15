import { Array, Option, pipe, Predicate, Result, Schema } from 'effect';
import { Yaml } from 'effect/encoding';

/**
 * Decodes bytes as UTF-8, keeping a byte order mark so that decoding and encoding again give back the same bytes.
 */
const decoder = new TextDecoder('utf-8', {
  ignoreBOM: true,
});

/**
 * Encodes text as UTF-8.
 */
const encoder = new TextEncoder();

/**
 * Decodes a JSON document into its value.
 */
const decodeJson = Schema.decodeResult(Schema.fromJsonString(Schema.Json));

/**
 * Narrows a parsed YAML value to JSON: YAML's dates and other tagged values are not JSON.
 */
const decodeYamlValue = Schema.decodeUnknownResult(Schema.Json);

/**
 * The text of bytes that are valid UTF-8, or none: invalid bytes decode to replacement characters, which do not encode
 * back to the same bytes.
 */
export const utf8Text = (bytes: Uint8Array): Option.Option<string> => {
  const text = decoder.decode(bytes);
  const encoded = encoder.encode(text);

  const same =
    encoded.length === bytes.length &&
    Array.every(Array.fromIterable(encoded), (byte, index) => {
      return byte === bytes[index];
    });

  if (!same) {
    return Option.none();
  }

  return Option.some(text);
};

/**
 * The value of a JSON document, or the parser's message when its syntax is invalid.
 */
export const requireJson = (text: string): Result.Result<Schema.Json, string> => {
  return pipe(
    decodeJson(text),
    Result.mapError((error) => {
      return error.message;
    }),
  );
};

/**
 * The value of a YAML document as JSON, or the parser's message when its syntax is invalid or it holds a value JSON
 * cannot.
 */
export const requireYaml = (text: string): Result.Result<Schema.Json, string> => {
  return pipe(
    Yaml.parse(text),
    Result.mapError((error) => {
      return error.message;
    }),
    Result.flatMap((value) => {
      return pipe(
        decodeYamlValue(value),
        Result.mapError((error) => {
          return error.message;
        }),
      );
    }),
  );
};

/**
 * Whether a JSON value is an array.
 */
export const isJsonArray = (value: Schema.Json): value is readonly Schema.Json[] => {
  return Array.isArray(value);
};

/**
 * Whether a JSON value is an object, not an array or `null`.
 */
export const isJsonObject = (value: Schema.Json): value is Schema.JsonObject => {
  return Predicate.isObject(value);
};
