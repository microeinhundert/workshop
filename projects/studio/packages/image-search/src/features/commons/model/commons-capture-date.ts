import { Array, Function, Option, pipe, Predicate, String } from 'effect';

import { CaptureDateEvidence, type CaptureDatePrecision, type CaptureDateSourceSchema } from '#src/shared/model/capture-date.ts';

/**
 * What Commons states about when a photograph was taken: the date its description page gives (`DateTimeOriginal` of
 * the extended metadata) and the date the camera wrote into the file (EXIF `DateTimeOriginal` of the common metadata),
 * each as written. The upload timestamp is no capture date and is never read.
 */
export interface CommonsCaptureStatements {
  readonly camera: Option.Option<string>;
  readonly description: Option.Option<string>;
}

/**
 * A date as one statement gives it: the ISO date at its precision, and where it comes from.
 */
interface StatedDate {
  readonly date: string;
  readonly precision: CaptureDatePrecision;
  readonly source: typeof CaptureDateSourceSchema.Type;
}

/**
 * A date a statement may be written as, alone or before a time of day: a year, a year and month, or a full date,
 * with real months and days of the month.
 */
const STATED_DATE = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)?(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/u;

/**
 * The machine-readable date of a description's `<time>` element.
 */
const TIME_ELEMENT_DATE = /datetime="([^"]+)"/u;

/**
 * Markup a description may wrap its date in.
 */
const MARKUP = /<[^>]*>/gu;

/**
 * The separators of the date in EXIF's `YYYY:MM:DD hh:mm:ss`.
 */
const EXIF_DATE_SEPARATORS = /^(\d{4}):(\d{2}):(\d{2})/u;

/**
 * The date a description states, as plain text: its `<time>` element's machine-readable date, or its text without
 * markup.
 */
const descriptionText = (stated: string) => {
  return pipe(
    stated,
    String.match(TIME_ELEMENT_DATE),
    Option.flatMap(Array.get(1)),
    Option.getOrElse(() => {
      return pipe(stated, String.replaceAll(MARKUP, ''), String.trim);
    }),
  );
};

/**
 * The precision of a matched date: as fine as the parts it names.
 */
const precisionOf = (match: RegExpMatchArray): CaptureDatePrecision => {
  if (Predicate.isNotUndefined(match[3])) {
    return 'day';
  }

  if (Predicate.isNotUndefined(match[2])) {
    return 'month';
  }

  return 'year';
};

/**
 * The ISO date a text states at its precision, or none when the text is anything but a plain date, such as an
 * approximate or a range.
 */
const statedDate = (text: string, source: StatedDate['source']): Option.Option<StatedDate> => {
  return pipe(
    text,
    String.match(STATED_DATE),
    Option.map((match) => {
      const precision = precisionOf(match);

      return {
        date: pipe(Array.getSomes([Array.get(match, 1), Option.fromUndefinedOr(match[2]), Option.fromUndefinedOr(match[3])]), Array.join('-')),
        precision,
        source,
      };
    }),
  );
};

/**
 * Whether two dates agree: the coarser one is the start of the finer one.
 */
const isAgreeing = (first: StatedDate, second: StatedDate) => {
  return pipe(first.date, String.startsWith(second.date)) || pipe(second.date, String.startsWith(first.date));
};

/**
 * The finer of two agreeing dates.
 */
const finer = (first: StatedDate, second: StatedDate) => {
  if (second.date.length > first.date.length) {
    return second;
  }

  return first;
};

/**
 * The evidence of one known date.
 */
const known = (stated: StatedDate) => {
  return CaptureDateEvidence.cases.Known.make(stated);
};

/**
 * Two dates that each statement gave.
 */
type DatePair = readonly [StatedDate, StatedDate];

/**
 * What two stated dates show: the finer of them when they agree, or both when they do not.
 */
const pairEvidence = ([first, second]: DatePair): CaptureDateEvidence => {
  if (isAgreeing(first, second)) {
    return known(finer(first, second));
  }

  return CaptureDateEvidence.cases.Conflicting.make({
    dates: [first.date, second.date],
  });
};

/**
 * What the statements together show: no date, one date, or two, which agree or conflict.
 */
const combined = (description: Option.Option<StatedDate>, camera: Option.Option<StatedDate>): CaptureDateEvidence => {
  return Option.match(Option.all([description, camera]), {
    onNone: () => {
      return Option.match(Option.orElse(description, Function.constant(camera)), {
        onNone: () => {
          return CaptureDateEvidence.cases.Unknown.make({});
        },
        onSome: known,
      });
    },
    onSome: pairEvidence,
  });
};

/**
 * The capture date Commons states for a photograph, as evidence: the dates its description page and its camera give,
 * each read only when it is a plain date, combined so that a date the two disagree on is conflicting.
 */
export const commonsCaptureDate = (statements: CommonsCaptureStatements): CaptureDateEvidence => {
  const description = Option.flatMap(statements.description, (stated) => {
    return statedDate(descriptionText(stated), 'description');
  });

  const camera = Option.flatMap(statements.camera, (stated) => {
    return statedDate(pipe(stated, String.replace(EXIF_DATE_SEPARATORS, '$1-$2-$3')), 'camera');
  });

  return combined(description, camera);
};
