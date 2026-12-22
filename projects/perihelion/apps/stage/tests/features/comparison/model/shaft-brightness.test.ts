import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array, Result, Schema } from 'effect';

import { OpenShaftDark, OpenShaftOffCentre, ShaftsDark } from '#src/features/comparison/model/comparison-failures.ts';
import type { ReadImage } from '#src/features/comparison/model/image-difference.ts';
import { requireShaftReport, requireShaftsShown, shaftPicture } from '#src/features/comparison/model/shaft-brightness.ts';

/**
 * The columns and the rows of the pictures measured: one pixel for each part the check cuts a picture into.
 */
const SIDE = 9;

/**
 * A picture nine pixels square from the greys of its rows, each nine columns from the left.
 */
const pictureOf = (file: string, rows: readonly (readonly number[])[]): ReadImage => {
  const pixels = Array.flatMap(Array.flatten(rows), (grey) => {
    return Array.replicate(grey, 3);
  });

  return {
    file,
    image: {
      height: SIDE,
      pixels: Uint8Array.from(pixels),
      width: SIDE,
    },
  };
};

/**
 * A picture whose rows are all alike, from the greys of its nine columns.
 */
const columnsOf = (file: string, columns: readonly number[]) => {
  return pictureOf(file, Array.replicate(columns, SIDE));
};

/**
 * A picture of a shaft in its middle column before a hall of one grey, which the shaft adds the light of each row to,
 * from the top.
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
 * What the report says of one shaft against the open one before a black hall.
 */
const measured = (shaft: ReadImage) => {
  return Result.getOrThrow(requireReport(OPEN, [shaft])).shafts[0];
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
 * How bright a hall and a shaft may be together before they reach the white of a picture.
 */
const Hall = Schema.Int.check(
  Schema.isBetween({
    maximum: 50,
    minimum: 0,
  }),
);

/**
 * A shaft's light, from the least share of the open shaft's 200 to a half of it.
 */
const Light = Schema.Int.check(
  Schema.isBetween({
    maximum: 100,
    minimum: 16,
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

  it('refuses an open picture whose shaft stands beside the middle', () => {
    const open = columnsOf('open.png', [0, 0, 0, 200, 60, 0, 0, 0, 0]);

    assertFailure(requireShown(open, [OPEN]), offCentre('60/255 bright in the middle of place 1 of 9 from the top and 200/255'));
  });

  it('refuses an open picture of a lit hall, where no shaft stands out', () => {
    const open = shaftBefore('open.png', 170, evenly(80));

    assertFailure(requireShown(open, [OPEN]), offCentre('250/255 bright in the middle of place 1 of 9 from the top and 170/255'));
  });

  it('takes an open shaft just twice as bright as what stands beside it, and refuses one just under', () => {
    const twice = columnsOf('open.png', [0, 0, 0, 50, 100, 0, 0, 0, 0]);
    const under = columnsOf('open.png', [0, 0, 0, 50, 99, 0, 0, 0, 0]);

    assertSuccess(requireShown(twice, []), undefined);
    assertFailure(requireShown(under, []), offCentre('99/255 bright in the middle of place 1 of 9 from the top and 50/255'));
  });

  it('refuses an open shaft too dark to measure against, naming its darkest place', () => {
    const open = shaftBefore('open.png', 0, [200, 200, 4, 200, 200, 200, 200, 200, 200]);

    assertFailure(
      requireShown(open, [OPEN]),
      OpenShaftDark.make({
        message: "open.png shows an open shaft of 4/255 in place 3 of 9 from the top: it is at least 5/255 all along the middle of the picture, so place the camera beside a lit head's beam, before a dark part of the hall.",
      }),
    );
  });

  it('holds a shaft to a half of its own median share: one bright place fails no even shaft', () => {
    const flare = shaftBefore('flare.png', 0, [140, 60, 60, 60, 60, 60, 60, 60, 60]);

    assertSuccess(requireShown(OPEN, [flare]), undefined);
    assert.strictEqual(measured(flare)?.least, 0.15);
  });

  it('finds the band where a shaft goes dark on the way, and takes one just at a half of the rest', () => {
    const dark = measured(shaftBefore('band.png', 0, [100, 100, 100, 100, 49, 100, 100, 100, 100]));
    const half = measured(shaftBefore('band.png', 0, [100, 100, 100, 100, 50, 100, 100, 100, 100]));

    assert.deepStrictEqual([dark?.darkest, dark?.isShown], [5, false]);
    assert.deepStrictEqual([half?.darkest, half?.isShown], [5, true]);
  });

  it('fails a shaft that falls toward the lens as the shader before the fix drew one, and takes one that falls by a quarter', () => {
    const gap = shaftBefore('gap.png', 0, [142, 142, 142, 142, 142, 126, 94, 50, 18]);
    const gobo = shaftBefore('gobo.png', 0, [100, 97, 94, 91, 88, 85, 82, 79, 76]);

    assertFailure(requireShown(OPEN, [gap]), shaftsDark('1 shaft goes dark along the beam against the open one in open.png: gap.png (9 % as bright in place 9 of 9 from the top, where at least 35.5 % should show)'));
    assertSuccess(requireShown(OPEN, [gobo]), undefined);
  });

  it('fails a shaft that is evenly darker than any image makes one, and takes one just at the least', () => {
    assert.strictEqual(measured(shaftBefore('lost.png', 0, evenly(15)))?.isShown, false);
    assert.strictEqual(measured(shaftBefore('least.png', 0, evenly(16)))?.isShown, true);
  });

  it('names each shaft that goes dark, in the order they were given', () => {
    const black = shaftBefore('a.png', 0, evenly(0));
    const shown = shaftBefore('b.png', 0, evenly(100));
    const gap = shaftBefore('c.png', 0, [142, 142, 142, 142, 142, 126, 94, 50, 18]);

    assertFailure(
      requireShown(OPEN, [black, shown, gap]),
      shaftsDark('2 shafts go dark along the beam against the open one in open.png: a.png (0 % as bright in place 1 of 9 from the top, where at least 8 % should show) and c.png (9 % as bright in place 9 of 9 from the top, where at least 35.5 % should show)'),
    );
  });

  it.prop('shows every even shaft at the least share or over it, however bright the hall behind it', [Light, Hall], ([light, hall]) => {
    const open = shaftBefore('open.png', hall, evenly(200));
    const shaft = shaftBefore('gobo.png', hall, evenly(light));

    assertSuccess(requireShown(open, [shaft]), undefined);
  });
});
