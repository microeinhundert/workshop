import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { constraintsOf, relaxationsOf, withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import type { SnapshotRelaxation } from '#src/features/snapshots/model/snapshot-relaxation.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * The labels of relaxations, in order.
 */
const labelsOf = (relaxations: readonly SnapshotRelaxation[]) => {
  return Array.map(relaxations, (relaxation) => {
    return relaxation.label;
  });
};

describe('Snapshot filter choices', () => {
  it('sets a filter to a choice the address can carry', () => {
    assert.deepStrictEqual(withChoice(DEFAULT_SNAPSHOT_QUERY, 'minMegapixels', '6'), {
      ...DEFAULT_SNAPSHOT_QUERY,
      minMegapixels: 6,
    });
  });

  it('sets a filter back to its default when its value is emptied', () => {
    assert.deepStrictEqual(
      withChoice(
        {
          ...DEFAULT_SNAPSHOT_QUERY,
          cameraModel: 'X100V',
          orientation: 'portrait',
        },
        'cameraModel',
        '',
      ),
      {
        ...DEFAULT_SNAPSHOT_QUERY,
        orientation: 'portrait',
      },
    );
  });

  it('keeps the query as it is for a value the filter does not take', () => {
    const query: SnapshotQuery = {
      ...DEFAULT_SNAPSHOT_QUERY,
      orientation: 'portrait',
    };

    assert.deepStrictEqual(withChoice(query, 'orientation', 'diagonal'), query);
  });

  it('offers to drop each narrowing filter and to include noncommercial licences', () => {
    const relaxations = relaxationsOf({
      ...DEFAULT_SNAPSHOT_QUERY,
      cameraModel: 'X100V',
      minMegapixels: 12,
      orientation: 'portrait',
    });

    assert.deepStrictEqual(relaxations, [
      {
        label: 'Drop “At least 12 MP”',
        relaxed: {
          ...DEFAULT_SNAPSHOT_QUERY,
          cameraModel: 'X100V',
          orientation: 'portrait',
        },
      },
      {
        label: 'Drop “Portrait”',
        relaxed: {
          ...DEFAULT_SNAPSHOT_QUERY,
          cameraModel: 'X100V',
          minMegapixels: 12,
        },
      },
      {
        label: 'Drop the camera model “X100V”',
        relaxed: {
          ...DEFAULT_SNAPSHOT_QUERY,
          minMegapixels: 12,
          orientation: 'portrait',
        },
      },
      {
        label: 'Include noncommercial licences (CC BY-NC, CC BY-NC-SA)',
        relaxed: {
          ...DEFAULT_SNAPSHOT_QUERY,
          cameraModel: 'X100V',
          licenceMode: 'noncommercial',
          minMegapixels: 12,
          orientation: 'portrait',
        },
      },
    ]);
  });

  it('offers nothing to relax for the default search with noncommercial licences already included', () => {
    assert.deepStrictEqual(
      relaxationsOf({
        ...DEFAULT_SNAPSHOT_QUERY,
        licenceMode: 'noncommercial',
      }),
      [],
    );
  });

  it('names every constraint the search applies', () => {
    assert.deepStrictEqual(
      constraintsOf({
        ...DEFAULT_SNAPSHOT_QUERY,
        cameraModel: 'X100V',
        minMegapixels: 12,
      }),
      [
        'Capture date: in the last five years',
        'Country: Any country',
        'Place: Anywhere',
        'Location evidence: Strict: the camera’s coordinates or capture-location metadata',
        'Licence: Commercial use with changes (CC0, public domain, CC BY, CC BY-SA)',
        'Original size: At least 12 MP',
        'Orientation: Any orientation',
        'Aspect ratio: Any aspect ratio',
        'Camera: Any camera',
        'Setting: Indoors or outdoors',
        'Photos with no setting evidence: Keep them',
        'Authenticity: Reviewable: no AI, stylized or heavily processed photos',
        'Camera model: X100V',
      ],
    );
  });

  it('sets a country and a place a shortcut names, and empties them back to no value', () => {
    const inMainz = withChoice(withChoice(DEFAULT_SNAPSHOT_QUERY, 'country', 'DE'), 'place', 'mainz');

    assert.deepStrictEqual(inMainz, {
      ...DEFAULT_SNAPSHOT_QUERY,
      country: 'DE',
      place: 'mainz',
    });

    assert.deepStrictEqual(withChoice(withChoice(inMainz, 'country', ''), 'place', ''), DEFAULT_SNAPSHOT_QUERY);
  });

  it('keeps the query as it is for a country or a place the finder does not know', () => {
    assert.deepStrictEqual(withChoice(DEFAULT_SNAPSHOT_QUERY, 'country', 'XX'), DEFAULT_SNAPSHOT_QUERY);
    assert.deepStrictEqual(withChoice(DEFAULT_SNAPSHOT_QUERY, 'place', 'atlantis'), DEFAULT_SNAPSHOT_QUERY);
  });

  it('offers to drop a country and a place, and to include inferred locations, while a strict location filter is set', () => {
    const query: SnapshotQuery = {
      ...DEFAULT_SNAPSHOT_QUERY,
      country: 'DE',
      place: 'mainz',
    };

    assert.deepStrictEqual(labelsOf(relaxationsOf(query)), ['Drop “Germany”', 'Drop “Mainz”', 'Include noncommercial licences (CC BY-NC, CC BY-NC-SA)', 'Include locations inferred from categories and tags']);
  });

  it('offers nothing to include inferred locations once they are included, or while no location is asked for', () => {
    const included: SnapshotQuery = {
      ...DEFAULT_SNAPSHOT_QUERY,
      licenceMode: 'noncommercial',
      locationEvidence: 'with-inferred',
    };

    assert.deepStrictEqual(
      labelsOf(
        relaxationsOf({
          ...included,
          country: 'DE',
        }),
      ),
      ['Drop “Germany”'],
    );

    assert.deepStrictEqual(relaxationsOf(included), []);
  });

  it('sets a scene from its chip and clears it with an empty value', () => {
    const chosen = withChoice(DEFAULT_SNAPSHOT_QUERY, 'scene', 'gastronomy');

    assert.deepStrictEqual([chosen.scene, withChoice(chosen, 'scene', '').scene], ['gastronomy', undefined]);
  });

  it('keeps the free text when the scene is cleared, and the scene when the text is cleared', () => {
    const both = withChoice(withChoice(DEFAULT_SNAPSHOT_QUERY, 'scene', 'events'), 'text', 'Sommer');

    assert.deepStrictEqual(
      [withChoice(both, 'scene', ''), withChoice(both, 'text', '')],
      [
        {
          ...DEFAULT_SNAPSHOT_QUERY,
          text: 'Sommer',
        },
        {
          ...DEFAULT_SNAPSHOT_QUERY,
          scene: 'events',
        },
      ],
    );
  });
});
