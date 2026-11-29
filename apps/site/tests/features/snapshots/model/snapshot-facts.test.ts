import { assert, describe, it } from '@effect/vitest';
import { CaptureDateEvidence } from '@studio/image-search/shared/model/capture-date.ts';

import { captureLabel, resolutionLabel, sourceLabel } from '#src/features/snapshots/model/snapshot-facts.ts';

describe('Snapshot facts', () => {
  it.each<{
    readonly evidence: CaptureDateEvidence;
    readonly label: string;
  }>([
    {
      evidence: CaptureDateEvidence.cases.Known.make({
        date: '2022-10-21',
        precision: 'day',
        source: 'description',
      }),
      label: 'Taken Oct 21, 2022',
    },
    {
      evidence: CaptureDateEvidence.cases.Known.make({
        date: '2023-05',
        precision: 'month',
        source: 'camera',
      }),
      label: 'Taken May 2023',
    },
    {
      evidence: CaptureDateEvidence.cases.Known.make({
        date: '2024',
        precision: 'year',
        source: 'description',
      }),
      label: 'Taken 2024',
    },
    {
      evidence: CaptureDateEvidence.cases.Unknown.make({}),
      label: 'Capture date unknown',
    },
    {
      evidence: CaptureDateEvidence.cases.Conflicting.make({
        dates: ['2022', '2019'],
      }),
      label: 'Capture date unclear',
    },
  ])('reads a capture date as "$label"', ({ evidence, label }) => {
    assert.strictEqual(captureLabel(evidence), label);
  });

  it('reads an original’s size in pixels and megapixels', () => {
    assert.strictEqual(
      resolutionLabel({
        height: 2816,
        width: 4800,
      }),
      '4800 × 2816 · 13.5 MP',
    );
  });

  it('names Commons as Wikimedia Commons', () => {
    assert.strictEqual(sourceLabel('commons'), 'Wikimedia Commons');
  });
});
