import { Number, Schema } from 'effect';

/**
 * A position on Earth in degrees, as a camera's GPS or a provider's geo records it: latitude from -90 to 90 and
 * longitude from -180 to 180.
 */
export const GeoPointSchema = Schema.Struct({
  lat: Schema.Finite.check(
    Schema.isBetween({
      maximum: 90,
      minimum: -90,
    }),
  ),
  lon: Schema.Finite.check(
    Schema.isBetween({
      maximum: 180,
      minimum: -180,
    }),
  ),
});

/**
 * A position on Earth, as {@link GeoPointSchema} decodes it.
 */
export type GeoPoint = typeof GeoPointSchema.Type;

/**
 * A box of latitudes and longitudes, wholly on one side of the antimeridian: `south` below `north`, `west` below
 * `east`.
 */
export const GeoBoxSchema = Schema.Struct({
  east: GeoPointSchema.fields.lon,
  north: GeoPointSchema.fields.lat,
  south: GeoPointSchema.fields.lat,
  west: GeoPointSchema.fields.lon,
});

/**
 * A box of latitudes and longitudes, as {@link GeoBoxSchema} decodes it.
 */
export type GeoBox = typeof GeoBoxSchema.Type;

/**
 * Whether a point lies in a box, its edges included.
 */
export const isPointInBox = (box: GeoBox, point: GeoPoint) => {
  const isBetweenLatitudes = Number.between(point.lat, {
    maximum: box.north,
    minimum: box.south,
  });

  return (
    isBetweenLatitudes &&
    Number.between(point.lon, {
      maximum: box.east,
      minimum: box.west,
    })
  );
};
