import { Array, Number, Option, pipe, String } from 'effect';

import type { FlickrExifResponse } from '#src/features/flickr/model/flickr-responses.ts';
import { exifNumberOf } from '#src/shared/lib/exif-number.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { deviceCamera } from '#src/shared/model/camera-device.ts';
import type { SnapshotCamera } from '#src/shared/model/camera.ts';
import type { SnapshotExif } from '#src/shared/model/snapshot-detail.ts';

/**
 * What the file's own EXIF says that the finder reads: the device, the exposure and lens, and the day the camera wrote
 * as the time of the shot (`YYYY-MM-DD`). Only these fields are read, so a serial number or the owner's name never
 * reaches the record.
 */
export interface FlickrExif {
  readonly camera: SnapshotCamera;
  readonly exif: SnapshotExif;
  readonly takenOn: Option.Option<string>;
}

/**
 * The EXIF of a photograph whose owner hides it or whose file holds none.
 */
export const NO_EXIF: FlickrExif = {
  camera: {
    kind: 'unknown',
  },
  exif: {},
  takenOn: Option.none(),
};

/**
 * The day of EXIF's `YYYY:MM:DD hh:mm:ss`.
 */
const EXIF_DAY = /^(\d{4}):(\d{2}):(\d{2})/u;

/**
 * The leading number of a measure (`50 mm`).
 */
const LEADING_NUMBER = /^[\d./]+/u;

/**
 * The raw value of an EXIF field by its label, when the file holds a non-empty one.
 */
const rawOf = (response: FlickrExifResponse, label: string) => {
  return pipe(
    Array.findFirst(response.photo.exif, (field) => {
      return field.label === label;
    }),
    Option.map((field) => {
      return String.trim(field.raw._content);
    }),
    Option.filter(String.isNonEmpty),
  );
};

/**
 * The number an EXIF field holds, rounded to a precision of decimals, ignoring a unit after it.
 */
const numberOf = (response: FlickrExifResponse, label: string, precision: number) => {
  return pipe(
    rawOf(response, label),
    Option.flatMapNullishOr((raw) => {
      return LEADING_NUMBER.exec(raw)?.[0];
    }),
    Option.flatMap(exifNumberOf),
    Option.map((number) => {
      return Number.round(number, precision);
    }),
  );
};

/**
 * The day the camera wrote as the time of the shot, as an ISO date.
 */
const takenOnOf = (response: FlickrExifResponse) => {
  return pipe(
    rawOf(response, 'Date and Time (Original)'),
    Option.flatMapNullishOr((raw) => {
      return EXIF_DAY.exec(raw);
    }),
    Option.map(([, year, month, day]) => {
      return `${year}-${month}-${day}`;
    }),
  );
};

/**
 * The exposure and lens a file's EXIF states: a field the file leaves out, or writes as no number, is left out.
 */
const exposureOf = (response: FlickrExifResponse): SnapshotExif => {
  return {
    ...optionalField('aperture', numberOf(response, 'Aperture', 1)),
    ...optionalField('exposureTime', rawOf(response, 'Exposure')),
    ...optionalField('focalLength', numberOf(response, 'Focal Length', 1)),
    ...optionalField('iso', numberOf(response, 'ISO Speed', 0)),
    ...optionalField(
      'lens',
      Option.orElse(rawOf(response, 'Lens Model'), () => {
        return rawOf(response, 'Lens');
      }),
    ),
  };
};

/**
 * What the finder reads of a photograph's EXIF answer.
 */
export const flickrExifOf = (response: FlickrExifResponse): FlickrExif => {
  return {
    camera: deviceCamera(rawOf(response, 'Make'), rawOf(response, 'Model')),
    exif: exposureOf(response),
    takenOn: takenOnOf(response),
  };
};
