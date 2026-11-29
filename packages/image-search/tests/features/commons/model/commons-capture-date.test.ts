import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { commonsCaptureDate } from '#src/features/commons/model/commons-capture-date.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';

describe('Commons capture date', () => {
  it.each<{
    readonly expected: CaptureDateEvidence;
    readonly stated: string;
  }>([
    {
      expected: CaptureDateEvidence.cases.Known.make({
        date: '2022-10-21',
        precision: 'day',
        source: 'description',
      }),
      stated: '2022-10-21 18:43:34',
    },
    {
      expected: CaptureDateEvidence.cases.Known.make({
        date: '2023-05',
        precision: 'month',
        source: 'description',
      }),
      stated: '2023-05',
    },
    {
      expected: CaptureDateEvidence.cases.Known.make({
        date: '2024',
        precision: 'year',
        source: 'description',
      }),
      stated: '2024',
    },
    {
      expected: CaptureDateEvidence.cases.Known.make({
        date: '2023-07-14',
        precision: 'day',
        source: 'description',
      }),
      stated: '<time class="dtstart" datetime="2023-07-14" lang="en">14 July 2023</time>',
    },
    {
      expected: CaptureDateEvidence.cases.Unknown.make({}),
      stated: 'circa 2022',
    },
    {
      expected: CaptureDateEvidence.cases.Unknown.make({}),
      stated: '2021-13-40',
    },
  ])('reads "$stated" from the description page', ({ expected, stated }) => {
    const evidence = commonsCaptureDate({
      camera: Option.none(),
      description: Option.some(stated),
    });

    assert.deepStrictEqual(evidence, expected);
  });

  it('reads the camera’s EXIF date when the description states none', () => {
    const evidence = commonsCaptureDate({
      camera: Option.some('2024:06:02 09:15:00'),
      description: Option.none(),
    });

    assert.deepStrictEqual(
      evidence,
      CaptureDateEvidence.cases.Known.make({
        date: '2024-06-02',
        precision: 'day',
        source: 'camera',
      }),
    );
  });

  it('keeps the finer date when the camera and the description agree', () => {
    const evidence = commonsCaptureDate({
      camera: Option.some('2024:06:02 09:15:00'),
      description: Option.some('2024'),
    });

    assert.deepStrictEqual(
      evidence,
      CaptureDateEvidence.cases.Known.make({
        date: '2024-06-02',
        precision: 'day',
        source: 'camera',
      }),
    );
  });

  it('reports dates the camera and the description disagree on as conflicting', () => {
    const evidence = commonsCaptureDate({
      camera: Option.some('2019:06:02 09:15:00'),
      description: Option.some('2024-06-02'),
    });

    assert.deepStrictEqual(
      evidence,
      CaptureDateEvidence.cases.Conflicting.make({
        dates: ['2024-06-02', '2019-06-02'],
      }),
    );
  });

  it('knows no capture date when neither states one', () => {
    const evidence = commonsCaptureDate({
      camera: Option.none(),
      description: Option.none(),
    });

    assert.deepStrictEqual(evidence, CaptureDateEvidence.cases.Unknown.make({}));
  });
});
