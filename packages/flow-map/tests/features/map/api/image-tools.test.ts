import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { readTools } from '#src/features/map/api/image-tools.ts';
import type { TextStyle } from '#src/features/map/lib/typesetter.ts';

/**
 * A plain text of the map.
 */
const PLAIN: TextStyle = {
  size: 15,
  spacing: 0,
  weight: 400,
};

layer(NodeServices.layer)('The typeface of an image', (it) => {
  // The widths are what Chromium 161 gave for the same texts.
  it.effect.each<{
    readonly style: TextStyle;
    readonly text: string;
    readonly width: number;
  }>([
    {
      style: PLAIN,
      text: 'Whoever orders in the morning has their bread at noon.',
      width: 372.484,
    },
    {
      style: PLAIN,
      text: 'AVATAR To, Ty: “fi” ffl 11:26',
      width: 179.625,
    },
    {
      style: {
        ...PLAIN,
        weight: 500,
      },
      text: '1 of 3 done',
      width: 75.875,
    },
    {
      style: {
        size: 17,
        spacing: -0.005,
        weight: 600,
      },
      text: 'The basket on a phone',
      width: 172.031,
    },
    {
      style: {
        size: 21,
        spacing: -0.015,
        weight: 700,
      },
      text: 'Ordering',
      width: 81.938,
    },
  ])('makes "$text" as wide as a browser does', ({ style, text, width }) => {
    return Effect.gen(function* () {
      const { typesetter } = yield* readTools('light');

      assert.approximately(typesetter.widthOf(text, style), width, 0.1);
    });
  });

  it.effect('does not join letters that are spaced', () => {
    return Effect.gen(function* () {
      const { typesetter } = yield* readTools('light');

      const start = {
        baseline: 0,
        left: 0,
      };

      const joined = typesetter.outline('fi', PLAIN, start);

      const spaced = typesetter.outline(
        'fi',
        {
          ...PLAIN,
          spacing: 0.00001,
        },
        start,
      );

      assert.notStrictEqual(joined, spaced);
    });
  });
});
