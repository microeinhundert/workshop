import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { daySections } from '#src/features/results/model/image-sections.ts';
import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { imageCard } from '#tests/helpers/gallery-cards.ts';

describe('Image sections', () => {
  it('sections consecutive images made on the same day, keeping each image at its place in the grid', () => {
    const sections = daySections(
      Array.map(
        [
          imageCard('evening', {
            created: '2026-11-18T20:00:00Z',
          }),
          imageCard('morning', {
            created: '2026-11-18T08:00:00Z',
          }),
          imageCard('earlier', {
            created: '2026-11-15',
          }),
        ],
        cardImage,
      ),
    );

    assert.deepStrictEqual(
      Array.map(sections, (section) => {
        return [
          Option.getOrNull(section.label),
          Array.map(section.entries, (entry) => {
            return entry.index;
          }),
        ];
      }),
      [
        ['Nov 18, 2026', [0, 1]],
        ['Nov 15, 2026', [2]],
      ],
    );
  });

  it('has no sections without images', () => {
    assert.deepStrictEqual(daySections([]), []);
  });
});
