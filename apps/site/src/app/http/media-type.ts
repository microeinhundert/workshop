import { Array, pipe, Schema, SchemaGetter, String } from 'effect';

/**
 * The media type of a `Content-Type` header, lower case and without its parameters.
 */
const mediaTypeOf = (contentType: string): string => {
  return pipe(contentType, String.split(';'), Array.headNonEmpty, String.trim, String.toLowerCase);
};

/**
 * A media type decoded from the text of a `Content-Type` header. Every text decodes.
 */
export const MediaTypeFromContentType = Schema.String.pipe(
  Schema.decodeTo(Schema.String, {
    decode: SchemaGetter.transform(mediaTypeOf),
    encode: SchemaGetter.passthrough(),
  }),
);
