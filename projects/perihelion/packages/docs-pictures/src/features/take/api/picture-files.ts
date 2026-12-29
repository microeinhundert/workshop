import { thrownText } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Match, Option, Result, Tuple } from 'effect';
import sharp from 'sharp';

import type { Recipe } from '#src/features/recipes/model/recipe.ts';
import { PictureUnconverted } from '#src/shared/model/picture-failures.ts';

/**
 * A picture before and after it was taken again.
 */
export interface ComparedPicture {
  readonly after: Uint8Array;
  /**
   * None for a new picture.
   */
  readonly before: Option.Option<Uint8Array>;
  readonly name: string;
}

/**
 * The most a picture may weigh, bytes.
 */
const MOST_BYTES = 300_000;

/**
 * How much of a picture's detail is kept: the first of these it is light enough at.
 */
const QUALITIES = Tuple.make(88, 80);

/**
 * How much of the detail is kept where a picture is too heavy at each of {@link QUALITIES}.
 */
const LEAST_QUALITY = 72;

/**
 * The size of one picture on the sheet that compares them, pixels.
 */
const CELL = {
  height: 360,
  width: 640,
};

/**
 * The height of the line that names a pair on the sheet, pixels.
 */
const LABEL_HEIGHT = 28;

/**
 * How far down the sheet one pair stands below the other, pixels.
 */
const ROW_HEIGHT = CELL.height + LABEL_HEIGHT;

/**
 * Runs a step of the picture library, whose failure names the picture.
 */
const pictureStep = <Value>(name: string, run: () => Promise<Value>) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return PictureUnconverted.make({
        cause,
        message: `The picture ${name} could not be converted: ${thrownText(cause)}`,
      });
    },
    try: run,
  });
};

/**
 * A capture at one quality, in the size and the format of its recipe.
 */
const encoded = (capture: string, recipe: Recipe, quality: number) => {
  const options = {
    quality,
  };

  return Match.value(recipe).pipe(
    Match.discriminatorsExhaustive('kind')({
      cut: ({ height, width }) => {
        return sharp(capture).resize(width, height).jpeg(options).toBuffer();
      },
      stage: ({ width }) => {
        return sharp(capture).resize(width).webp(options).toBuffer();
      },
      warning: ({ width }) => {
        return sharp(capture).resize(width).webp(options).toBuffer();
      },
    }),
  );
};

/**
 * A capture as the docs show it: in the size of its recipe, and light enough for a page.
 */
export const docsPicture = Effect.fn('docsPicture')(function* (name: string, capture: string, recipe: Recipe) {
  /**
   * The picture at one quality.
   */
  const atQuality = (quality: number) => {
    return pictureStep(name, () => {
      return encoded(capture, recipe, quality);
    });
  };

  const light = yield* Effect.findFirstFilter(QUALITIES, (quality) => {
    return Effect.map(
      atQuality(quality),
      Result.liftPredicate(({ byteLength }) => {
        return byteLength <= MOST_BYTES;
      }, Function.constVoid),
    );
  });

  if (Option.isSome(light)) {
    return light.value;
  }

  return yield* atQuality(LEAST_QUALITY);
});

/**
 * The line that names a pair on the sheet.
 */
const label = (name: string) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL.width * 2}" height="${LABEL_HEIGHT}"><text x="8" y="20" fill="white" font-family="Helvetica, sans-serif" font-size="18">${name}: before, after</text></svg>`;

  return pictureStep(name, () => {
    return sharp(new TextEncoder().encode(svg)).png().toBuffer();
  });
};

/**
 * One picture at the size of the sheet's cells.
 */
const cell = (name: string, picture: Uint8Array) => {
  return pictureStep(name, () => {
    return sharp(picture)
      .resize(CELL.width, CELL.height, {
        fit: 'contain',
      })
      .png()
      .toBuffer();
  });
};

/**
 * The layers of a pair on the sheet: its name, the old picture on the left and the new one on the right.
 */
const pairLayers = Effect.fnUntraced(function* ({ after, before, name }: ComparedPicture, row: number) {
  const top = row * ROW_HEIGHT;

  const old = yield* Effect.transposeOption(
    Option.map(before, (picture) => {
      return cell(name, picture);
    }),
  );

  const oldLayer = Option.map(old, (input) => {
    return {
      input,
      left: 0,
      top: top + LABEL_HEIGHT,
    };
  });

  return [
    {
      input: yield* label(name),
      left: 0,
      top,
    },
    ...Option.toArray(oldLayer),
    {
      input: yield* cell(name, after),
      left: CELL.width,
      top: top + LABEL_HEIGHT,
    },
  ];
});

/**
 * One PNG with every picture before on the left and after on the right, a row each.
 */
export const comparisonSheet = Effect.fn('comparisonSheet')(function* (pictures: readonly ComparedPicture[]) {
  const layers = yield* Effect.forEach(pictures, pairLayers, {
    concurrency: 4,
  });

  return yield* pictureStep('sheet', () => {
    return sharp({
      create: {
        background: 'black',
        channels: 3,
        height: pictures.length * ROW_HEIGHT,
        width: CELL.width * 2,
      },
    })
      .composite(Array.flatten(layers))
      .png()
      .toBuffer();
  });
});
