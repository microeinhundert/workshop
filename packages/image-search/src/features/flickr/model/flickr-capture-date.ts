import { LookupTable } from '@studio/effect-kit';
import { Array, Function, Option, pipe } from 'effect';

import { CaptureDateEvidence, type CaptureDatePrecision } from '#src/shared/model/capture-date.ts';

/**
 * What Flickr states of when a photograph was taken: the date as written (`2023-05-01 12:34:56`), its granularity
 * (0 exact, 4 month, 6 year, 8 circa) and whether the date is unknown (Flickr then fills in the upload time).
 */
export interface FlickrTakenDate {
  readonly granularity: number;
  readonly taken: string;
  readonly unknown: number;
}

/**
 * How a granularity reads: the precision it is known at and the leading part of the written date that holds it.
 */
interface GranularityReading {
  readonly pattern: RegExp;
  readonly precision: CaptureDatePrecision;
}

/**
 * The granularities Flickr states a plain date at, by their number: 0 the day, 4 the month, 6 the year, each read from
 * the start of the written date with real months and days of the month. Circa (8) and any other granularity are no
 * plain date.
 */
const READINGS = LookupTable.make<'0' | '4' | '6', GranularityReading>({
  0: {
    pattern: /^(\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?!\d)/u,
    precision: 'day',
  },
  4: {
    pattern: /^(\d{4}-(?:0[1-9]|1[0-2]))(?!\d)/u,
    precision: 'month',
  },
  6: {
    pattern: /^([12]\d{3})(?!\d)/u,
    precision: 'year',
  },
});

/**
 * The value of Flickr's `datetakenunknown` flag that marks the date as unknown.
 */
const UNKNOWN_FLAG = 1;

/**
 * The part of a written date that a reading holds, when the date starts with it.
 */
const datePartOf = (reading: GranularityReading, taken: string) => {
  return pipe(Option.fromNullOr(reading.pattern.exec(taken)), Option.flatMap(Array.get(1)));
};

/**
 * The capture date Flickr states, as evidence: unknown when its `datetakenunknown` flag is set (the date is then Flickr's
 * stand-in, never a capture date), when its granularity is circa or one the finder does not read, or when the date does
 * not read at its granularity; otherwise the date at the precision its granularity names, so a month or a year is held to
 * the date-precision rules of the capture window. The date is the owner's or Flickr's statement, not the camera's
 * record, so its source is `description`.
 */
export const flickrCaptureDate = (stated: FlickrTakenDate): CaptureDateEvidence => {
  if (stated.unknown === UNKNOWN_FLAG) {
    return CaptureDateEvidence.cases.Unknown.make({});
  }

  return pipe(
    LookupTable.lookup(READINGS, `${stated.granularity}`),
    Option.flatMap((reading) => {
      return Option.map(datePartOf(reading, stated.taken), (date) => {
        return CaptureDateEvidence.cases.Known.make({
          date,
          precision: reading.precision,
          source: 'description',
        });
      });
    }),
    Option.getOrElse(() => {
      return CaptureDateEvidence.cases.Unknown.make({});
    }),
  );
};

/**
 * The capture date with the day the camera wrote in the file's EXIF: a day the two agree on is the camera's record, so
 * its source is `camera`; two days that differ conflict. A date known only to the month or the year, an unknown one and
 * a file without an EXIF day stay as they are.
 */
export const confirmedByCamera = (evidence: CaptureDateEvidence, takenOn: Option.Option<string>): CaptureDateEvidence => {
  return CaptureDateEvidence.match(evidence, {
    Conflicting: Function.constant(evidence),
    Known: (known) => {
      if (known.precision !== 'day') {
        return evidence;
      }

      return Option.match(takenOn, {
        onNone: Function.constant(evidence),
        onSome: (day) => {
          if (day === known.date) {
            return CaptureDateEvidence.cases.Known.make({
              ...known,
              source: 'camera',
            });
          }

          return CaptureDateEvidence.cases.Conflicting.make({
            dates: [known.date, day],
          });
        },
      });
    },
    Unknown: Function.constant(evidence),
  });
};
