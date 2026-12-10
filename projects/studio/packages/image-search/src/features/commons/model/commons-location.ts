import { Array, Function, Option, pipe, Predicate, Record, Schema, String } from 'effect';

import { fileMetadataText, metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsCoordinate, CommonsImageInfo, CommonsPage } from '#src/features/commons/model/commons-responses.ts';
import { countryOfCode } from '#src/shared/model/geography/country-codes.ts';
import { type GeoPoint, GeoPointSchema } from '#src/shared/model/geography/geo-point.ts';
import { resolveLocation } from '#src/shared/model/snapshot-location-resolution.ts';
import type { SnapshotLocation } from '#src/shared/model/snapshot-location.ts';

/**
 * A coordinate as the extended metadata writes it: a number, or text holding one.
 */
const decodeDegrees = Schema.decodeUnknownOption(Schema.Union([Schema.Finite, Schema.FiniteFromString]));

/**
 * A position, when its latitude and longitude lie on Earth.
 */
const decodePoint = Schema.decodeUnknownOption(GeoPointSchema);

/**
 * The name the file's own IPTC and XMP metadata gives the country code of where the photograph was taken (the location
 * created). The bare `CountryCode` may be the location shown and the codes of `CountryCodeDest` are, which name the
 * depicted place, so neither counts.
 */
const CAPTURE_COUNTRY_FIELD = 'CountryCodeCreated';

/**
 * The separator of a file's category names.
 */
const CATEGORY_SEPARATOR = '|';

/**
 * Whether the type a template gave a coordinate is the camera's, or none.
 */
const isCameraType = (type: string | undefined) => {
  return Predicate.isUndefined(type) || type === 'camera';
};

/**
 * Whether the globe a coordinate names is Earth, or none.
 */
const isOnEarth = (globe: string | undefined) => {
  return Predicate.isUndefined(globe) || globe === 'earth';
};

/**
 * Whether GeoData's coordinate is the camera's: the page's primary coordinate on Earth, which its template did not
 * type as anything but the camera. The depicted place (`{{Object location}}`) is a secondary coordinate, and any
 * other type is no camera.
 */
const isCameraCoordinate = (coordinate: CommonsCoordinate) => {
  if (coordinate.primary !== true) {
    return false;
  }

  return isCameraType(coordinate.type) && isOnEarth(coordinate.globe);
};

/**
 * What the location of a file reads of its page: the coordinates GeoData holds for it.
 */
export type LocatedPage = Pick<CommonsPage, 'coordinates'>;

/**
 * The camera's coordinate GeoData holds for the file page.
 */
const pageCameraPoint = (page: LocatedPage): Option.Option<GeoPoint> => {
  return pipe(Array.findFirst(page.coordinates ?? [], isCameraCoordinate), Option.flatMap(decodePoint));
};

/**
 * One coordinate of the camera's EXIF GPS in the extended metadata.
 */
const exifDegrees = (info: CommonsImageInfo, name: string) => {
  return pipe(
    Option.fromUndefinedOr(info.extmetadata),
    Option.flatMap(Record.get(name)),
    Option.flatMap((field) => {
      return decodeDegrees(field.value);
    }),
  );
};

/**
 * The position the camera's EXIF GPS recorded, public in the extended metadata. The depicted place
 * (`ObjectLatitude`, `ObjectLongitude`) is never read.
 */
const exifPoint = (info: CommonsImageInfo): Option.Option<GeoPoint> => {
  return Option.flatMap(
    Option.all({
      lat: exifDegrees(info, 'GPSLatitude'),
      lon: exifDegrees(info, 'GPSLongitude'),
    }),
    decodePoint,
  );
};

/**
 * The country the file's own metadata names as where the photograph was taken.
 */
const captureCountry = (info: CommonsImageInfo) => {
  return Option.flatMap(fileMetadataText(info, CAPTURE_COUNTRY_FIELD), countryOfCode);
};

/**
 * The names of a file's categories.
 */
const categoriesOf = (info: CommonsImageInfo) => {
  return pipe(metadataText(info, 'Categories'), Option.map(String.split(CATEGORY_SEPARATOR)), Option.getOrElse(Function.constant<readonly string[]>([])));
};

/**
 * Where a file's photograph was taken, with its evidence: the camera's coordinate (the file page's primary GeoData
 * coordinate, or the EXIF GPS), the country of its capture-location metadata, or its categories as inferred; and
 * unknown otherwise. The uploader's and the depicted place's locations are never read.
 */
export const commonsLocation = (page: LocatedPage, info: CommonsImageInfo): SnapshotLocation => {
  return resolveLocation({
    cameraPoint: Option.orElse(pageCameraPoint(page), () => {
      return exifPoint(info);
    }),
    captureCountry: captureCountry(info),
    mentions: categoriesOf(info),
  });
};
