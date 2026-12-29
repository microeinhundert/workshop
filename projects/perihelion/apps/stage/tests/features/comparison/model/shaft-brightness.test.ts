import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array, Number, Result, Schema } from 'effect';

import { OpenShaftDark, OpenShaftOffCentre, ShaftBrighterThanOpen, ShaftPictureTooSmall, ShaftsDark } from '#src/features/comparison/model/comparison-failures.ts';
import type { ReadImage } from '#src/features/comparison/model/image-difference.ts';
import { requireShaftReport, requireShaftsShown, shaftPicture } from '#src/features/comparison/model/shaft-brightness.ts';

/**
 * The columns and the rows the check cuts a picture into, and those of the pictures measured here: a pixel a part.
 */
const SIDE = 9;

/**
 * A picture from the greys of its rows from the top, each from the left.
 */
const pictureOf = (file: string, rows: readonly (readonly number[])[]): ReadImage => {
  const greys = Array.flatten(rows);

  const pixels = Array.flatMap(greys, (grey) => {
    return Array.replicate(grey, 3);
  });

  return {
    file,
    image: {
      height: rows.length,
      pixels: Uint8Array.from(pixels),
      width: greys.length / rows.length,
    },
  };
};

/**
 * A picture whose rows are all alike, from the greys of its columns.
 */
const columnsOf = (file: string, columns: readonly number[]) => {
  return pictureOf(file, Array.replicate(columns, SIDE));
};

/**
 * A picture of a shaft in its middle column before a hall of one
 * grey, which the shaft adds the light of each row to, from the top.
 */
const shaftBefore = (file: string, hall: number, light: readonly number[]) => {
  return pictureOf(
    file,
    Array.map(light, (value) => {
      return [hall, hall, hall, hall, hall + value, hall, hall, hall, hall];
    }),
  );
};

/**
 * One light in all nine rows.
 */
const evenly = (light: number) => {
  return Array.replicate(light, SIDE);
};

/**
 * An open shaft before a black hall.
 */
const OPEN = shaftBefore('open.png', 0, evenly(200));

/**
 * The report on shafts against an open one.
 */
const requireReport = (open: ReadImage, shafts: readonly ReadImage[]) => {
  return requireShaftReport(shaftPicture(open), Array.map(shafts, shaftPicture));
};

/**
 * The verdict on shafts against an open one: nothing, or the failure.
 */
const requireShown = (open: ReadImage, shafts: readonly ReadImage[]) => {
  return Result.flatMap(requireReport(open, shafts), requireShaftsShown);
};

/**
 * What the report says of one shaft against an open one, before a black hall where none is given.
 */
const measured = (shaft: ReadImage, open = OPEN) => {
  return Result.getOrThrow(requireReport(open, [shaft])).shafts[0];
};

/**
 * The failure of shafts that go dark, by what the message says of each.
 */
const shaftsDark = (dark: string) => {
  return ShaftsDark.make({
    message: `${dark}. A head's image takes the same share of its beam's light at every distance.`,
  });
};

/**
 * The failure of an open shaft that does not stand out, by what the message says of it.
 */
const offCentre = (bright: string) => {
  return OpenShaftOffCentre.make({
    message: `open.png is ${bright} beside it: the open shaft stands in the middle of the picture, at least 2 times as bright as anything beside it, so point the camera at the beam, before a dark part of the hall.`,
  });
};

/**
 * The failure of an open shaft too dark to measure against, by the light it shows and where.
 */
const openDark = (light: string) => {
  return OpenShaftDark.make({
    message: `open.png shows an open shaft of ${light} of 9 from the top: it is at least 5/255 all along the middle of the picture, so place the camera beside a lit head's beam, before a dark part of the hall, and give the picture of the open shaft first.`,
  });
};

/**
 * The failure of a shaft brighter than the open one, by what the message says of it.
 */
const brighter = (bright: string) => {
  return ShaftBrighterThanOpen.make({
    message: `${bright} of 9 from the top: an image only takes light from its beam, so give the picture of the open shaft first, of the same head at the same level.`,
  });
};

/**
 * The failure of an open picture with fewer pixels a side than there are places, by its size.
 */
const tooSmall = (size: string) => {
  return ShaftPictureTooSmall.make({
    message: `open.png is ${size}: a shaft is measured in 9 places, so a picture is at least 9 pixels wide and high.`,
  });
};

/**
 * A picture large enough that one channel of one part moves its mean by less than the print shows: 82 pixels a part.
 */
const largePicture = (columns: readonly number[]) => {
  const row = Array.flatMap(columns, (grey) => {
    return Array.replicate(grey, 82);
  });

  return pictureOf('open.png', Array.replicate(row, SIDE * 82));
};

/**
 * A pixel of the middle column of a {@link largePicture}, in its first row.
 */
const MIDDLE_PIXEL = SIDE * 41 - 1;

/**
 * A picture with one more or less in one channel of a pixel of its first row.
 */
const nudged = ({ file, image }: ReadImage, pixel: number, by: number): ReadImage => {
  return {
    file,
    image: {
      ...image,
      pixels: image.pixels.with(pixel * 3, (image.pixels[pixel * 3] ?? 0) + by),
    },
  };
};

/**
 * How bright a hall may be behind an open shaft of 200 before the two reach the white of a picture.
 */
const Hall = Schema.Int.check(
  Schema.isBetween({
    maximum: 50,
    minimum: 0,
  }),
);

/**
 * A shaft's light, from none to the open shaft's 200.
 */
const Light = Schema.Int.check(
  Schema.isBetween({
    maximum: 200,
    minimum: 0,
  }),
);

describe('Shaft brightness', () => {
  it('measures the middle column alone, whatever stands in the others', () => {
    const shaft = columnsOf('gobo.png', [90, 0, 0, 0, 100, 0, 0, 0, 90]);

    assert.deepStrictEqual(measured(shaft)?.shares, Array.replicate(0.5, SIDE));
  });

  it('takes the hall behind a shaft off its light, so a dead shaft before a lit hall reads none', () => {
    const open = shaftBefore('open.png', 10, evenly(40));
    const dead = shaftBefore('dead.png', 10, evenly(0));

    assertFailure(requireShown(open, [dead]), shaftsDark('1 shaft goes dark along the beam against the open one in open.png: dead.png (0 % as bright in place 1 of 9 from the top, where at least 8 % should show)'));
  });

  it('takes the middle of a hall that is brighter on one side for what stands behind the shaft', () => {
    const open = columnsOf('open.png', [6, 6, 6, 6, 30, 14, 14, 14, 14]);
    const dead = columnsOf('dead.png', [6, 6, 6, 6, 10, 14, 14, 14, 14]);
    const live = columnsOf('gobo.png', [6, 6, 6, 6, 20, 14, 14, 14, 14]);

    assert.deepStrictEqual(measured(dead, open)?.shares, evenly(0));
    assert.deepStrictEqual(measured(live, open)?.shares, evenly(0.5));
  });

  it('reads no light where the middle is darker than the hall', () => {
    const shaded = columnsOf('shaded.png', [90, 90, 90, 90, 10, 90, 90, 90, 90]);

    assert.deepStrictEqual(measured(shaded)?.shares, evenly(0));
  });

  it('refuses an open picture whose shaft stands beside the middle', () => {
    const open = columnsOf('open.png', [0, 0, 0, 200, 60, 0, 0, 0, 0]);

    assertFailure(requireShown(open, [OPEN]), offCentre('60/255 bright in the middle of place 1 of 9 from the top and 200/255'));
  });

  it('refuses an open picture with a shaft nearly as bright at its edge', () => {
    const open = columnsOf('open.png', [150, 0, 0, 0, 200, 0, 0, 0, 0]);

    assertFailure(requireShown(open, [OPEN]), offCentre('200/255 bright in the middle of place 1 of 9 from the top and 150/255'));
  });

  it('refuses an open picture whose shaft leaves the middle at one place, naming it', () => {
    const along = [0, 0, 0, 0, 200, 0, 0, 0, 0];
    const open = pictureOf('open.png', [along, along, along, along, along, along, [0, 0, 0, 200, 60, 0, 0, 0, 0], along, along]);

    assertFailure(requireShown(open, [OPEN]), offCentre('60/255 bright in the middle of place 7 of 9 from the top and 200/255'));
  });

  it('refuses an open shaft before a hall more than half as bright as the two together', () => {
    const open = shaftBefore('open.png', 170, evenly(80));

    assertFailure(requireShown(open, [OPEN]), offCentre('250/255 bright in the middle of place 1 of 9 from the top and 170/255'));
  });

  it('refuses an open picture of a lit hall with no shaft in it', () => {
    const open = shaftBefore('open.png', 170, evenly(0));

    assertFailure(requireShown(open, [OPEN]), openDark('0/255 in place 1'));
  });

  it('takes an open shaft just twice as bright as what stands beside it, and refuses one just under', () => {
    const twice = columnsOf('open.png', [0, 0, 0, 50, 100, 0, 0, 0, 0]);
    const under = columnsOf('open.png', [0, 0, 0, 50, 99, 0, 0, 0, 0]);

    assertSuccess(requireShown(twice, []), undefined);
    assertFailure(requireShown(under, []), offCentre('99/255 bright in the middle of place 1 of 9 from the top and 50/255'));
  });

  it.each([
    {
      by: -1,
      changed: 'its middle a little darker',
      pixel: MIDDLE_PIXEL,
    },
    {
      by: 1,
      changed: 'what stands beside it a little brighter',
      pixel: MIDDLE_PIXEL - 82,
    },
  ])('judges how far an open shaft stands out by the numbers it would name, $changed', ({ by, pixel }) => {
    const open = largePicture([0, 0, 0, 50, 100, 0, 0, 0, 0]);

    assertSuccess(requireShown(nudged(open, pixel, by), []), undefined);
  });

  it('refuses an open shaft too dark to measure against, naming its darkest place, and takes one just bright enough', () => {
    const dark = shaftBefore('open.png', 0, [200, 200, 4, 200, 200, 200, 200, 200, 200]);
    const enough = shaftBefore('open.png', 0, [200, 200, 5, 200, 200, 200, 200, 200, 200]);

    assertFailure(requireShown(dark, []), openDark('4/255 in place 3'));
    assertSuccess(requireShown(enough, []), undefined);
  });

  it('refuses a picture with fewer pixels a side than there are places, by its size', () => {
    const low = pictureOf('open.png', Array.replicate([0, 0, 0, 0, 200, 0, 0, 0, 0], 8));
    const narrow = columnsOf('open.png', [0, 0, 0, 0, 200, 0, 0, 0]);

    assertFailure(requireShown(low, []), tooSmall('9 × 8'));
    assertFailure(requireShown(narrow, []), tooSmall('8 × 9'));
  });

  it('refuses a shaft brighter than the open one, as two pictures given the wrong way round show', () => {
    const gobo = shaftBefore('gobo.png', 0, evenly(80));

    assertFailure(requireShown(gobo, [OPEN]), brighter('open.png is 250 % as bright as the open shaft in gobo.png in place 1'));
  });

  it('takes a shaft as bright as the open one, and up to a twentieth brighter, which the noise of two captures makes it', () => {
    const twentieth = shaftBefore('open.png', 0, evenly(210));
    const more = shaftBefore('more.png', 0, [200, 200, 200, 211, 200, 200, 200, 200, 200]);

    assertSuccess(requireShown(OPEN, [OPEN, twentieth]), undefined);
    assertFailure(requireShown(OPEN, [more]), brighter('more.png is 105.5 % as bright as the open shaft in open.png in place 4'));
  });

  it('names the first of several shafts brighter than the open one', () => {
    const first = shaftBefore('first.png', 0, evenly(220));
    const second = shaftBefore('second.png', 0, evenly(240));

    assertFailure(requireShown(OPEN, [first, second]), brighter('first.png is 110 % as bright as the open shaft in open.png in place 1'));
  });

  it('holds a shaft to its own upper quartile, so two bright places fail no even shaft', () => {
    const flares = shaftBefore('flares.png', 0, [140, 60, 60, 60, 140, 60, 60, 60, 60]);

    assertSuccess(requireShown(OPEN, [flares]), undefined);
    assert.strictEqual(measured(flares)?.least, 0.189);
  });

  it('finds the band where a shaft goes dark on the way, and takes one just at the least', () => {
    const dark = measured(shaftBefore('band.png', 0, [100, 100, 100, 100, 62, 100, 100, 100, 100]));
    const least = measured(shaftBefore('band.png', 0, [100, 100, 100, 100, 63, 100, 100, 100, 100]));

    assert.deepStrictEqual([dark?.darkest, dark?.isShown], [5, false]);
    assert.deepStrictEqual([least?.darkest, least?.isShown], [5, true]);
  });

  it('fails a shaft that falls toward the lens, also where more of it is dark than lit', () => {
    const gap = shaftBefore('gap.png', 0, [142, 142, 142, 142, 142, 126, 94, 50, 18]);
    const long = shaftBefore('long.png', 0, [142, 142, 142, 18, 18, 18, 18, 18, 18]);

    assertFailure(requireShown(OPEN, [gap]), shaftsDark('1 shaft goes dark along the beam against the open one in open.png: gap.png (9 % as bright in place 9 of 9 from the top, where at least 44.73 % should show)'));
    assertFailure(requireShown(OPEN, [long]), shaftsDark('1 shaft goes dark along the beam against the open one in open.png: long.png (9 % as bright in place 4 of 9 from the top, where at least 44.73 % should show)'));
  });

  it('fails a shaft that falls steadily to a third, and takes one that falls by a quarter, as the gobos do', () => {
    const third = shaftBefore('third.png', 0, [120, 110, 100, 90, 80, 70, 60, 50, 40]);
    const quarter = shaftBefore('quarter.png', 0, [100, 97, 94, 91, 88, 85, 82, 79, 76]);

    assert.strictEqual(measured(third)?.isShown, false);
    assert.strictEqual(measured(quarter)?.isShown, true);
  });

  it('gives shares and the least of them to four decimals', () => {
    const open = shaftBefore('open.png', 0, evenly(30));
    const third = measured(shaftBefore('third.png', 0, evenly(10)), open);

    assert.deepStrictEqual(third?.shares, evenly(0.3333));
    assert.strictEqual(third?.least, 0.21);
  });

  it('names a share in percent without the digits its product runs to', () => {
    const lost = shaftBefore('lost.png', 0, evenly(14));

    assertFailure(requireShown(OPEN, [lost]), shaftsDark('1 shaft goes dark along the beam against the open one in open.png: lost.png (7 % as bright in place 1 of 9 from the top, where at least 8 % should show)'));
  });

  it('gives the open light to four decimals, the hall taken off it', () => {
    const hall = [10, 10, 11];
    const row = Array.flatten([hall, hall, hall, hall, [100, 101, 101], hall, hall, hall, hall]);
    const open = pictureOf('open.png', Array.replicate(row, SIDE));

    assert.deepStrictEqual(Result.getOrThrow(requireReport(open, [])).open.light, evenly(90.3334));
  });

  it('names each shaft that goes dark, in the order they were given', () => {
    const black = shaftBefore('a.png', 0, evenly(0));
    const shown = shaftBefore('b.png', 0, evenly(100));
    const gap = shaftBefore('c.png', 0, [142, 142, 142, 142, 142, 126, 94, 50, 18]);

    assertFailure(
      requireShown(OPEN, [black, shown, gap]),
      shaftsDark('2 shafts go dark along the beam against the open one in open.png: a.png (0 % as bright in place 1 of 9 from the top, where at least 8 % should show) and c.png (9 % as bright in place 9 of 9 from the top, where at least 44.73 % should show)'),
    );
  });

  it.prop('reads the same share of an even shaft whatever the hall behind it, and shows it from 8 % on', [Light, Hall], ([light, hall]) => {
    const open = shaftBefore('open.png', hall, evenly(200));
    const shaft = measured(shaftBefore('gobo.png', hall, evenly(light)), open);

    assert.deepStrictEqual(shaft?.shares, evenly(Number.round(light / 200, 4)));
    assert.strictEqual(shaft?.isShown, light >= 16);
  });
});
