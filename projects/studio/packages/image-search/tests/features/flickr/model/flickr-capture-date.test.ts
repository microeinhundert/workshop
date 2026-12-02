import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { confirmedByCamera, flickrCaptureDate } from '#src/features/flickr/model/flickr-capture-date.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';

/**
 * The evidence of a known date stated by Flickr.
 */
const known = (date: string, precision: 'day' | 'month' | 'year') => {
  return CaptureDateEvidence.cases.Known.make({
    date,
    precision,
    source: 'description',
  });
};

describe('Flickr capture date', () => {
  it.each([
    {
      expected: known('2025-06-14', 'day'),
      granularity: 0,
      name: 'an exact date as a day',
      taken: '2025-06-14 10:30:00',
    },
    {
      expected: known('2025-06', 'month'),
      granularity: 4,
      name: 'a month granularity as a month',
      taken: '2025-06-01 00:00:00',
    },
    {
      expected: known('2025', 'year'),
      granularity: 6,
      name: 'a year granularity as a year',
      taken: '2025-01-01 00:00:00',
    },
    {
      expected: CaptureDateEvidence.cases.Unknown.make({}),
      granularity: 8,
      name: 'a circa granularity as no date',
      taken: '2025-06-01 00:00:00',
    },
    {
      expected: CaptureDateEvidence.cases.Unknown.make({}),
      granularity: 0,
      name: 'a date that is no real day as no date',
      taken: '2025-13-45 00:00:00',
    },
    {
      expected: CaptureDateEvidence.cases.Unknown.make({}),
      granularity: 6,
      name: 'the zero year as no date',
      taken: '0000-00-00 00:00:00',
    },
  ])('reads $name', ({ expected, granularity, taken }) => {
    assert.deepStrictEqual(
      flickrCaptureDate({
        granularity,
        taken,
        unknown: 0,
      }),
      expected,
    );
  });

  it('reads a date flagged unknown as no date, whatever it says', () => {
    assert.deepStrictEqual(
      flickrCaptureDate({
        granularity: 0,
        taken: '2025-06-14 10:30:00',
        unknown: 1,
      }),
      CaptureDateEvidence.cases.Unknown.make({}),
    );
  });

  describe('confirmed by the camera', () => {
    it.each([
      {
        evidence: known('2025-06-14', 'day'),
        expected: CaptureDateEvidence.cases.Known.make({
          date: '2025-06-14',
          precision: 'day',
          source: 'camera',
        }),
        name: 'a day the camera wrote too becomes the camera’s record',
        takenOn: Option.some('2025-06-14'),
      },
      {
        evidence: known('2025-06-14', 'day'),
        expected: CaptureDateEvidence.cases.Conflicting.make({
          dates: ['2025-06-14', '2025-06-15'],
        }),
        name: 'a day the camera wrote differently conflicts',
        takenOn: Option.some('2025-06-15'),
      },
      {
        evidence: known('2025-06-14', 'day'),
        expected: known('2025-06-14', 'day'),
        name: 'a day without an EXIF day stays',
        takenOn: Option.none(),
      },
      {
        evidence: known('2025-06', 'month'),
        expected: known('2025-06', 'month'),
        name: 'a month stays a month',
        takenOn: Option.some('2025-06-14'),
      },
      {
        evidence: CaptureDateEvidence.cases.Unknown.make({}),
        expected: CaptureDateEvidence.cases.Unknown.make({}),
        name: 'an unknown date stays unknown',
        takenOn: Option.some('2025-06-14'),
      },
      {
        evidence: CaptureDateEvidence.cases.Conflicting.make({
          dates: ['2024', '2025'],
        }),
        expected: CaptureDateEvidence.cases.Conflicting.make({
          dates: ['2024', '2025'],
        }),
        name: 'conflicting dates stay conflicting',
        takenOn: Option.some('2025-06-14'),
      },
    ])('holds $name', ({ evidence, expected, takenOn }) => {
      assert.deepStrictEqual(confirmedByCamera(evidence, takenOn), expected);
    });
  });
});
