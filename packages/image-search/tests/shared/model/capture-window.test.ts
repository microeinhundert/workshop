import { assert, describe, it } from '@effect/vitest';
import { DateTime, Result } from 'effect';

import { CaptureDateEvidence, type CaptureDatePrecision } from '#src/shared/model/capture-date.ts';
import { type CaptureExclusion, captureWindowAt, requireCaptureInWindow } from '#src/shared/model/capture-window.ts';

/**
 * The rolling window on 28 November 2026 in Berlin.
 */
const WINDOW = captureWindowAt(DateTime.makeUnsafe('2026-11-28T10:00:00Z'));

/**
 * A capture date known from a source at a precision.
 */
const captured = (date: string, precision: CaptureDatePrecision) => {
  return CaptureDateEvidence.cases.Known.make({
    date,
    precision,
    source: 'description',
  });
};

describe('Capture window', () => {
  it('reaches back five calendar years from today in Berlin', () => {
    assert.deepStrictEqual(WINDOW, {
      first: '2021-11-28',
      last: '2026-11-28',
    });
  });

  it('takes the date in Berlin, past midnight there while it is still the day before in UTC', () => {
    const window = captureWindowAt(DateTime.makeUnsafe('2026-11-27T23:30:00Z'));

    assert.strictEqual(window.last, '2026-11-28');
  });

  it.each<{
    readonly date: string;
    readonly precision: CaptureDatePrecision;
  }>([
    {
      date: '2021-11-28',
      precision: 'day',
    },
    {
      date: '2026-11-28',
      precision: 'day',
    },
    {
      date: '2022-03',
      precision: 'month',
    },
    {
      date: '2023',
      precision: 'year',
    },
  ])('admits $date, a $precision inside the window', ({ date, precision }) => {
    assert.isTrue(Result.isSuccess(requireCaptureInWindow(captured(date, precision), WINDOW)));
  });

  it.each<{
    readonly date: string;
    readonly precision: CaptureDatePrecision;
    readonly reason: CaptureExclusion;
  }>([
    {
      date: '2021-11-27',
      precision: 'day',
      reason: 'before-window',
    },
    {
      date: '2026-11-29',
      precision: 'day',
      reason: 'future',
    },
    {
      date: '2021-11',
      precision: 'month',
      reason: 'boundary-ambiguous',
    },
    {
      date: '2021',
      precision: 'year',
      reason: 'boundary-ambiguous',
    },
    {
      date: '2026',
      precision: 'year',
      reason: 'boundary-ambiguous',
    },
    {
      date: '2027',
      precision: 'year',
      reason: 'future',
    },
  ])('excludes $date at $precision precision as $reason', ({ date, precision, reason }) => {
    const verdict = requireCaptureInWindow(captured(date, precision), WINDOW);

    assert.deepStrictEqual(verdict, Result.fail(reason));
  });

  it('excludes an unknown capture date', () => {
    const verdict = requireCaptureInWindow(CaptureDateEvidence.cases.Unknown.make({}), WINDOW);

    assert.deepStrictEqual(verdict, Result.fail('unknown'));
  });

  it('excludes capture dates that its sources disagree on', () => {
    const verdict = requireCaptureInWindow(
      CaptureDateEvidence.cases.Conflicting.make({
        dates: ['2023-05-01', '2019-05-01'],
      }),
      WINDOW,
    );

    assert.deepStrictEqual(verdict, Result.fail('conflicting'));
  });
});
