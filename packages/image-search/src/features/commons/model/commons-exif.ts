import { Array, Match, Number, Option, pipe, Predicate, Schema, String } from 'effect';

import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import { optionalField } from '#src/features/commons/model/optional-field.ts';
import type { SnapshotExif } from '#src/shared/model/snapshot-detail.ts';

/**
 * A rational as EXIF writes it, a numerator over a denominator (`28/10`).
 */
const RATIONAL = /^(\d+)\/(\d+)$/u;

/**
 * A value of the file's own metadata the finder reads: text or a number, or a list of them, which is how the API writes
 * a field a file may repeat (`ISOSpeedRatings`). Anything else is no value of an exposure.
 */
const ExifValueSchema = Schema.Union([Schema.String, Schema.Finite, Schema.NonEmptyArray(Schema.Union([Schema.String, Schema.Finite]))]);

/**
 * A value of the file's own metadata, when it is one the finder reads.
 */
const decodeExifValue = Schema.decodeUnknownOption(ExifValueSchema);

/**
 * The text of a value of the file's own metadata: a string or a number as it is, or the first of a list.
 */
const textOf = (value: typeof ExifValueSchema.Type): Option.Option<string> => {
  return Match.value(value).pipe(
    Match.when(Predicate.isString, (text) => {
      return Option.some(String.trim(text)).pipe(Option.filter(String.isNonEmpty));
    }),
    Match.when(Predicate.isNumber, (number) => {
      return Option.some(`${number}`);
    }),
    Match.orElse(([first]) => {
      return textOf(first);
    }),
  );
};

/**
 * A field of the file's own metadata, by its name, as text.
 */
const exifText = (info: CommonsImageInfo, name: string) => {
  return pipe(
    Array.findFirst(info.commonmetadata ?? [], (field) => {
      return field.name === name;
    }),
    Option.flatMap((field) => {
      return decodeExifValue(field.value);
    }),
    Option.flatMap(textOf),
  );
};

/**
 * A number as text: a rational divided out, or a decimal as written; none for anything else.
 */
const numberOf = (text: string) => {
  return pipe(
    Option.fromNullOr(RATIONAL.exec(text)),
    Option.flatMap(([, numerator, denominator]) => {
      return Option.all([Number.parse(numerator ?? ''), Number.parse(denominator ?? '')]);
    }),
    Option.flatMap(([numerator, denominator]) => {
      return Number.divide(numerator, denominator);
    }),
    Option.orElse(() => {
      return Number.parse(text);
    }),
  );
};

/**
 * A field of the file's own metadata as a number, rounded to a precision of decimals.
 */
const exifNumber = (info: CommonsImageInfo, name: string, precision: number) => {
  return pipe(
    exifText(info, name),
    Option.flatMap(numberOf),
    Option.map((number) => {
      return Number.round(number, precision);
    }),
  );
};

/**
 * The lens and the exposure a file's own EXIF states: only these fields are read, so a serial number, the owner's name
 * or any other field never reaches the record. A field the file leaves out, or writes as no number, is left out.
 */
export const commonsExif = (info: CommonsImageInfo): SnapshotExif => {
  return {
    ...optionalField('aperture', exifNumber(info, 'FNumber', 1)),
    ...optionalField('exposureTime', exifText(info, 'ExposureTime')),
    ...optionalField('focalLength', exifNumber(info, 'FocalLength', 1)),
    ...optionalField('iso', exifNumber(info, 'ISOSpeedRatings', 0)),
    ...optionalField(
      'lens',
      Option.orElse(exifText(info, 'LensModel'), () => {
        return exifText(info, 'Lens');
      }),
    ),
  };
};
