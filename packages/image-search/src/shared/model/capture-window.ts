import { DateTime, Function, Match, Result, Schema } from 'effect';

import { CaptureDateEvidence, type CaptureDatePrecision } from '#src/shared/model/capture-date.ts';

/**
 * The time zone whose calendar the window counts in.
 */
const WINDOW_ZONE = DateTime.zoneMakeNamedUnsafe('Europe/Berlin');

/**
 * How many calendar years the window reaches back.
 */
const WINDOW_YEARS = 5;

/**
 * The days a photograph's capture date must fall within: from `first` to `last`, both included, as ISO dates.
 */
export interface CaptureWindow {
  readonly first: string;
  readonly last: string;
}

/**
 * Why a capture date keeps a photograph out of the window: none is known, its sources disagree, it lies after today
 * or before the window, or its precision spans one of the window's ends, so it may lie on either side.
 */
export const CaptureExclusionSchema = Schema.Literals(['before-window', 'boundary-ambiguous', 'conflicting', 'future', 'unknown']);

/**
 * Why a capture date keeps a photograph out of the window, as {@link CaptureExclusionSchema} decodes it.
 */
export type CaptureExclusion = typeof CaptureExclusionSchema.Type;

/**
 * The first and last day a date at its precision may stand for, as ISO dates.
 */
interface DatePeriod {
  readonly first: string;
  readonly last: string;
}

/**
 * What a date at each precision is extended by to read its first and last day: nothing for a day, the first and 31st
 * for a month, which no real day of the month passes, and the first and last of the months for a year.
 */
const periodEndsOf: (precision: CaptureDatePrecision) => DatePeriod = Match.type<CaptureDatePrecision>().pipe(
  Match.when(
    'day',
    Function.constant<DatePeriod>({
      first: '',
      last: '',
    }),
  ),
  Match.when(
    'month',
    Function.constant<DatePeriod>({
      first: '-01',
      last: '-31',
    }),
  ),
  Match.when(
    'year',
    Function.constant<DatePeriod>({
      first: '-01-01',
      last: '-12-31',
    }),
  ),
  Match.exhaustive,
);

/**
 * The days a date at its precision may stand for: the day itself, every day of its month, or every day of its year.
 */
const periodOf = (date: string, precision: CaptureDatePrecision): DatePeriod => {
  const ends = periodEndsOf(precision);

  return {
    first: date + ends.first,
    last: date + ends.last,
  };
};

/**
 * The rolling window at a moment: the last five calendar years in Berlin, from the same day five years ago to today.
 */
export const captureWindowAt = (now: DateTime.DateTime): CaptureWindow => {
  const today = DateTime.setZone(now, WINDOW_ZONE);

  return {
    first: DateTime.formatIsoDate(
      DateTime.subtract(today, {
        years: WINDOW_YEARS,
      }),
    ),
    last: DateTime.formatIsoDate(today),
  };
};

/**
 * Where a known date's period lies against the window: inside it, after today, before the window, or across an end.
 */
const requirePlaceInWindow = (period: DatePeriod, window: CaptureWindow): Result.Result<string, CaptureExclusion> => {
  if (period.first > window.last) {
    return Result.fail('future');
  }

  if (period.last < window.first) {
    return Result.fail('before-window');
  }

  if (period.first < window.first || period.last > window.last) {
    return Result.fail('boundary-ambiguous');
  }

  return Result.succeed(period.first);
};

/**
 * The strict capture-date rule: a photograph passes only with one capture date, known at a precision whose every day
 * lies within the window; it gives the first day the date stands for, or why it is kept out.
 */
export const requireCaptureInWindow = (evidence: CaptureDateEvidence, window: CaptureWindow): Result.Result<string, CaptureExclusion> => {
  return CaptureDateEvidence.match(evidence, {
    Conflicting: (): Result.Result<string, CaptureExclusion> => {
      return Result.fail('conflicting');
    },
    Known: (known) => {
      return requirePlaceInWindow(periodOf(known.date, known.precision), window);
    },
    Unknown: (): Result.Result<string, CaptureExclusion> => {
      return Result.fail('unknown');
    },
  });
};
