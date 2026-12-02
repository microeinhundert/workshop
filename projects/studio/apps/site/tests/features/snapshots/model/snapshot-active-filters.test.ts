import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { type ActiveFilter, activeFiltersOf } from '#src/features/snapshots/model/snapshot-active-filters.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';

/**
 * The labels of active filters, in order.
 */
const labelsOf = (filters: readonly ActiveFilter[]) => {
  return Array.map(filters, (filter) => {
    return filter.label;
  });
};

describe('Active snapshot filters', () => {
  it('names none while the search is the default one', () => {
    assert.deepStrictEqual(activeFiltersOf(DEFAULT_SNAPSHOT_QUERY), []);
  });

  it('names the words, the scene, each filter off its default and the camera model, in that order', () => {
    const filters = activeFiltersOf({
      ...DEFAULT_SNAPSHOT_QUERY,
      aspect: '16:9',
      cameraModel: 'X100V',
      country: 'ES',
      scene: 'gastronomy',
      text: 'Biergarten',
    });

    assert.deepStrictEqual(labelsOf(filters), ['“Biergarten”', 'Gastronomy', 'Spain', 'Aspect ratio: 16:9', 'Camera model: X100V']);
  });

  it('names a filter by its own name, so a filter that is taken off is the one that is named', () => {
    const filters = activeFiltersOf({
      ...DEFAULT_SNAPSHOT_QUERY,
      camera: 'phone',
      minMegapixels: 6,
    });

    assert.deepStrictEqual(
      Array.map(filters, (filter) => {
        return filter.name;
      }),
      ['minMegapixels', 'camera'],
    );
  });
});
