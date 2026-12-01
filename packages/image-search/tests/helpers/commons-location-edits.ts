import { Effect, Record, Schema, String } from 'effect';

import type { CommonsCoordinateSchema } from '#src/features/commons/model/commons-responses.ts';

/**
 * Writes a value as JSON text.
 */
const jsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * One coordinate of a file page as GeoData's `coordinates` prop writes it.
 */
export type PageCoordinate = typeof CommonsCoordinateSchema.Encoded;

/**
 * An edit of the camera-dated fixture's text that gives its file page the coordinates GeoData answers.
 */
export const withPageCoordinates = Effect.fnUntraced(function* (coordinates: readonly PageCoordinate[]) {
  const text = yield* jsonText(coordinates);

  return String.replace('"title": "File:Street.jpg",', `"title": "File:Street.jpg", "coordinates": ${text},`);
});

/**
 * An edit of the camera-dated fixture's text that gives its file the extended metadata fields, as its description page
 * states them.
 */
export const describedWith = Effect.fnUntraced(function* (fields: { readonly [name: string]: number | string }) {
  const text = yield* jsonText(
    Record.map(fields, (value) => {
      return {
        value,
      };
    }),
  );

  return String.replace('"mime": "image/jpeg"', `"extmetadata": ${text}, "mime": "image/jpeg"`);
});
