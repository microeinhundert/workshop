import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Number, Order, pipe, String } from 'effect';
import sharp from 'sharp';

import { EXAMPLE_GROUP, EXAMPLE_MAP, LATER_ATTACHMENT, OPEN_BLOCK, STILL_MAP } from '#.storybook/example-map.ts';
import { flowMapImage } from '#src/features/map/api/flow-map-image.ts';
import { flowMapPng } from '#src/features/map/api/flow-map-png.ts';
import type { FlowMapDescription } from '#src/features/map/model/flow-map-description.ts';
import { placeId } from '#src/features/map/model/place-id.ts';
import { pixelDifference } from '#tests/helpers/pixel-difference.ts';

/**
 * How far the map stands from the edges of its image.
 */
const MARGIN = 24;

/**
 * The example with another title over its group.
 */
const titled = (title: string): FlowMapDescription => {
  return {
    ...EXAMPLE_MAP,
    groups: [
      {
        ...EXAMPLE_GROUP,
        title,
      },
    ],
  };
};

/**
 * An image as the most cases want it.
 */
const imageOf = (description: FlowMapDescription, isOpen = false) => {
  return flowMapImage(description, {
    isOpen,
    scheme: 'light',
    width: 1200,
  });
};

layer(NodeServices.layer)('The image of a map', (it) => {
  it.effect.each([
    { atMost: 0.007, name: 'side by side', picture: 'flow-map-map-map-still.png', width: 1200 },
    { atMost: 0.018, name: 'in one column', picture: 'flow-map-map-map-still-phone.png', width: 390 },
  ])('looks as the component does with its blocks $name', ({ atMost, picture, width }) => {
    return Effect.gen(function* () {
      const image = yield* flowMapImage(STILL_MAP, {
        isOpen: false,
        scheme: 'light',
        width: width + 2 * MARGIN,
      });

      const png = yield* flowMapPng(image, 1);

      const size = {
        height: image.height - 2 * MARGIN,
        width,
      };

      const difference = yield* pixelDifference(
        [
          png,
          {
            ...size,
            left: MARGIN,
            top: MARGIN,
          },
        ],
        [
          `tests/pictures/${picture}`,
          {
            ...size,
            left: 0,
            top: 0,
          },
        ],
      );

      assert.isBelow(difference, atMost);
    });
  });

  it.effect('shows how far a group is as the component does', () => {
    return Effect.gen(function* () {
      const image = yield* flowMapImage(EXAMPLE_MAP, {
        isOpen: false,
        scheme: 'light',
        width: 1200 + 2 * MARGIN,
      });

      const png = yield* flowMapPng(image, 1);

      const size = {
        height: 106,
        width: 320,
      };

      const difference = yield* pixelDifference(
        [
          png,
          {
            ...size,
            left: MARGIN,
            top: MARGIN,
          },
        ],
        [
          'tests/pictures/flow-map-map-map-main.png',
          {
            ...size,
            left: 0,
            top: 0,
          },
        ],
      );

      assert.isBelow(difference, 0.022);
    });
  });

  it.effect('is yellow where something is due', () => {
    return Effect.gen(function* () {
      const { svg } = yield* imageOf({
        ...STILL_MAP,
        groups: [
          {
            ...EXAMPLE_GROUP,
            beside: [
              {
                ...OPEN_BLOCK,
                attachments: [
                  {
                    ...LATER_ATTACHMENT,
                    isDue: true,
                  },
                ],
              },
            ],
            line: [],
          },
        ],
      });

      assert.include(svg, 'fill="#ffde2e"');
      assert.notInclude(svg, 'fill="#fff6c7"');
    });
  });

  it.effect('says in words what it shows, and what is behind a press only where it is open', () => {
    return Effect.gen(function* () {
      const folded = yield* imageOf(EXAMPLE_MAP);
      const open = yield* imageOf(EXAMPLE_MAP, true);

      assert.strictEqual(
        folded.words,
        'The morning. 1 of 3 done. Whoever comes at seven finds warm bread. Fetch the wood. Leads to: Heat the ovens. Make the dough. In the kitchen since 05:10. Kneading the dough for a hundred loaves. Then: the rolls. 25 min so far, usual is 40 min. Leads to: Heat the ovens. To sign later: Taste the first loaf. Heat the ovens.',
      );
      assert.include(open.words, 'Done: Buy the flour. Goes on: Make the dough. To do: Heat the ovens.');
      assert.include(open.words, 'Taste the first loaf. Expected at noon. Only the baker knows how it should taste. Page 12: the order of the day.');
      assert.isAbove(open.svg.length, folded.svg.length);
    });
  });

  it.effect('loads nothing, runs nothing and needs no typeface', () => {
    return Effect.gen(function* () {
      const { svg } = yield* imageOf(EXAMPLE_MAP, true);

      assert.notMatch(svg, /<(?:text|script|style|image|foreignObject|use)\b|href=|\son\w+=|url\((?!#)|font-/u);
    });
  });

  it.effect('is dark where the caller wants it dark', () => {
    return Effect.gen(function* () {
      const { svg } = yield* flowMapImage(EXAMPLE_MAP, {
        isOpen: false,
        scheme: 'dark',
        width: 1200,
      });

      assert.include(svg, 'fill="#1a1a1d"');
      assert.notInclude(svg, '#f5f5f1');
    });
  });

  it.effect('draws each block over the shadow of the one before it', () => {
    return Effect.gen(function* () {
      const letters = Array.fromIterable('abcdefghijklmnop');

      const { svg } = yield* imageOf({
        connections: [],
        groups: [
          {
            ...EXAMPLE_GROUP,
            beside: [],
            line: Array.map(letters, (letter) => {
              return {
                ...OPEN_BLOCK,
                id: placeId(`block-${letter}`),
              };
            }),
          },
        ],
      });

      const tops = pipe(
        svg,
        String.matchAll(/<rect x="[\d.]+" y="(?<top>[\d.]+)" width="[\d.]+" height="52" rx="14" fill="#ffffff"/gu),
        Array.fromIterable,
        Array.map(({ groups: { top = '' } = {} }) => {
          return Number.parse(top);
        }),
        Array.getSomes,
      );

      assert.lengthOf(tops, letters.length);
      assert.deepStrictEqual(tops, Array.sort(tops, Order.Number));
    });
  });

  it.effect('covers the lines that run past what a group is for', () => {
    return Effect.gen(function* () {
      const { svg } = yield* imageOf(EXAMPLE_MAP);
      const [, ...afterLines] = String.split(svg, 'marker-end=');

      assert.match(Array.join(afterLines, ''), /<rect x="-\d+" y="-\d+" [^>]*fill="#f5f5f1"/u);
    });
  });

  it.effect('keeps its words whole where they hold signs of SVG', () => {
    return Effect.gen(function* () {
      const { svg } = yield* imageOf(titled('Bread & "rolls" <fresh>'));

      assert.include(svg, 'aria-label="Bread &amp; &quot;rolls&quot; &lt;fresh&gt;. ');
    });
  });

  it.effect('names the letters that the typeface does not have', () => {
    return Effect.gen(function* () {
      const failure = yield* imageOf(titled('Brot 🍞 и хлеб 🍞')).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'LettersMissing');
      assert.strictEqual(failure.message, 'The typeface of the map has no letter for 🍞 и х л е б: leave it out of the description');
    });
  });

  it.effect('has as many pixels as asked for in its PNG', () => {
    return Effect.gen(function* () {
      const image = yield* imageOf(EXAMPLE_MAP);
      const png = yield* flowMapPng(image, 2);

      const { height, width } = yield* Effect.promise(() => {
        return sharp(png).metadata();
      });

      assert.deepStrictEqual([width, height], [2400, image.height * 2]);
    });
  });

  it.effect('says so where it cannot become a PNG', () => {
    return Effect.gen(function* () {
      const failure = yield* flowMapPng(
        {
          height: 1,
          svg: 'no image',
          width: 1,
          words: '',
        },
        1,
      ).pipe(Effect.flip);

      assert.strictEqual(failure.message, 'The map could not be turned into a PNG');
    });
  });
});
