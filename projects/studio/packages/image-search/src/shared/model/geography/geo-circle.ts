import { Array, Number } from 'effect';

import type { GeoBox, GeoPoint } from '#src/shared/model/geography/geo-point.ts';

/**
 * A circle on Earth: its centre and its radius in kilometres.
 */
export interface GeoCircle extends GeoPoint {
  readonly radiusKm: number;
}

/**
 * The mean radius of Earth in kilometres.
 */
const EARTH_RADIUS_KM = 6371;

/**
 * Degrees in a half turn, to turn degrees into radians.
 */
const HALF_TURN_DEGREES = 180;

/**
 * Decimals a circle's centre keeps: about 10 metres.
 */
const CENTRE_DECIMALS = 4;

/**
 * An angle in degrees as radians.
 */
const radiansOf = (degrees: number) => {
  return (degrees * Math.PI) / HALF_TURN_DEGREES;
};

/**
 * The great-circle distance between two points in kilometres, by the haversine formula.
 */
export const distanceKm = (from: GeoPoint, to: GeoPoint) => {
  const latitudes = radiansOf(to.lat - from.lat);
  const longitudes = radiansOf(to.lon - from.lon);

  const half = Math.sin(latitudes / 2) ** 2 + Math.cos(radiansOf(from.lat)) * Math.cos(radiansOf(to.lat)) * Math.sin(longitudes / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(half));
};

/**
 * The centre of a box.
 */
const centreOf = (box: GeoBox): GeoPoint => {
  return {
    lat: Number.round((box.north + box.south) / 2, CENTRE_DECIMALS),
    lon: Number.round((box.east + box.west) / 2, CENTRE_DECIMALS),
  };
};

/**
 * The four corners of a box.
 */
const cornersOf = (box: GeoBox): readonly GeoPoint[] => {
  return [
    {
      lat: box.north,
      lon: box.east,
    },
    {
      lat: box.north,
      lon: box.west,
    },
    {
      lat: box.south,
      lon: box.east,
    },
    {
      lat: box.south,
      lon: box.west,
    },
  ];
};

/**
 * The circle around a box's centre that covers the whole box: its radius is the distance to the farthest corner,
 * rounded up to a whole kilometre.
 */
export const circleAround = (box: GeoBox): GeoCircle => {
  const centre = centreOf(box);

  const farthest = Array.reduce(
    Array.map(cornersOf(box), (corner) => {
      return distanceKm(centre, corner);
    }),
    0,
    Number.max,
  );

  return {
    ...centre,
    radiusKm: Math.ceil(farthest),
  };
};
