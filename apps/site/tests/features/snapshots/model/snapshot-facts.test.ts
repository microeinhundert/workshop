import { assert, describe, it } from '@effect/vitest';
import { CaptureDateEvidence } from '@studio/image-search/shared/model/capture-date.ts';
import type { LicenceKind } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotLocation } from '@studio/image-search/shared/model/snapshot-location.ts';

import { authenticityLabel, captureLabel, licenceLabel, locationLabel, obligationsLabel, resolutionLabel, sourceLabel } from '#src/features/snapshots/model/snapshot-facts.ts';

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

  it.each<{
    readonly kind: LicenceKind;
    readonly obligations: string;
  }>([
    {
      kind: 'cc0',
      obligations: 'No conditions',
    },
    {
      kind: 'cc-by',
      obligations: 'Credit the creator',
    },
    {
      kind: 'cc-by-sa',
      obligations: 'Credit the creator · Share alike',
    },
    {
      kind: 'cc-by-nc-sa',
      obligations: 'Credit the creator · Share alike · Noncommercial use only',
    },
  ])('reads what $kind asks of a reuser as "$obligations"', ({ kind, obligations }) => {
    assert.strictEqual(obligationsLabel(kind), obligations);
  });

  it('names a licence by the provider’s name, or by its kind when the provider states none', () => {
    assert.deepStrictEqual(
      [
        licenceLabel({
          kind: 'cc-by-sa',
          name: 'CC BY-SA 4.0',
        }),
        licenceLabel({
          kind: 'unknown',
        }),
      ],
      ['CC BY-SA 4.0', 'Unknown licence'],
    );
  });

  it('reads a creator’s statement as declared, never as a verified camera original', () => {
    assert.strictEqual(authenticityLabel('creator-declared-sooc'), 'Creator-declared SOOC');
  });

  it.each<{
    readonly label: string;
    readonly location: SnapshotLocation;
  }>([
    {
      label: 'Germany · GPS-supported',
      location: {
        country: 'DE',
        evidence: 'gps',
        point: {
          lat: 52.52,
          lon: 13.4,
        },
      },
    },
    {
      label: 'Germany · Metadata-supported',
      location: {
        country: 'DE',
        evidence: 'metadata',
      },
    },
    {
      label: 'Hamburg, Germany · Inferred',
      location: {
        country: 'DE',
        evidence: 'inferred',
        place: 'hamburg',
      },
    },
    {
      label: 'Location unknown',
      location: {
        evidence: 'unknown',
      },
    },
  ])('reads a location as "$label"', ({ label, location }) => {
    assert.strictEqual(locationLabel(location), label);
  });
});
