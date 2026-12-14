import { assert, describe, it } from '@effect/vitest';
import { CaptureDateEvidence, type LicenceKind } from '@microeinhundert/studio-image-search';
import { Option } from 'effect';

import { authenticityLabel, licenceLabel, obligationsLabel, resolutionLabel, settingLabel, sourceLabel } from '#src/features/snapshots/model/snapshot-facts.ts';

describe('Snapshot facts', () => {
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

  it('reads a known setting with the first category that evidences it', () => {
    assert.deepStrictEqual(
      settingLabel({
        reasons: ['Category: Beer gardens in Bavaria', 'Category: Parks in Munich'],
        status: 'outdoor',
      }),
      Option.some('Outdoors · Category: Beer gardens in Bavaria'),
    );
  });

  it('says nothing of a setting the categories leave unknown', () => {
    assert.deepStrictEqual(
      settingLabel({
        reasons: ['Category: Kitchens', 'Category: Parks'],
        status: 'unknown',
      }),
      Option.none(),
    );
  });
});
