import { Array, Number, Order, Result, Schema } from 'effect';

import { OpenShaftDark, ShaftsDark } from '#src/features/comparison/model/comparison-failures.ts';
import { frameBrightness } from '#src/features/comparison/model/frame-steps.ts';
import type { RawImage } from '#src/features/comparison/model/image-difference.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The least share of the open shaft's brightness a shaft through an image keeps in any of its places. The darkest
 * function the heads have, an iris three tenths open, keeps 23 % of it; a shaft whose image is not drawn keeps 0 %.
 */
const LEAST_SHARE = 0.05;

/**
 * The least part of a shaft's own largest share it keeps in every place. An image takes the same share of its beam's
 * light at every distance, so the share stays even along the shaft: one that falls under a half of itself loses light
 * on the way. The picture's tone curve and the image's shape move it by less.
 */
const LEAST_EVENNESS = 0.5;

/**
 * The least brightness of the open shaft, in 255ths, that a shaft through an image is measured against.
 */
const LEAST_OPEN = 5;

/**
 * The places a shaft is measured in from the top of its picture to its foot, and the columns the picture is cut into:
 * the shaft stands in the middle one.
 */
const PLACES = 9;

/**
 * The decimals a brightness and a percentage are named to in a message.
 */
const MESSAGE_DECIMALS = 1;

/**
 * How bright the shafts through the heads' images are against the open one, in each place from the top of the picture
 * to its foot, with the least share each should show in all of them: what `compare shafts` prints. The open shaft's
 * brightness is in 255ths, the others' a share of it.
 */
export const ShaftReport = Schema.Struct({
  open: Schema.Array(Schema.Finite),
  shafts: Schema.Array(
    Schema.Struct({
      file: Schema.String,
      least: Schema.Finite,
      shares: Schema.Array(Schema.Finite),
    }),
  ),
});

/**
 * How bright the shafts through the heads' images are against the open one.
 */
export type ShaftReport = typeof ShaftReport.Type;

/**
 * A picture of a shaft: its file and how bright each of its places is, in 255ths, from the top to the foot.
 */
export interface ShaftPicture {
  readonly brightness: readonly number[];
  readonly file: string;
}

/**
 * One place of a shaft, counted from 1 at the top of the picture, and what was measured there.
 */
interface ShaftPlace {
  readonly place: number;
  readonly value: number;
}

/**
 * How bright a picture's middle column is in each place from the top to the foot.
 */
export const shaftBrightness = (image: RawImage) => {
  const middle = Math.floor(PLACES / 2);

  return Array.filter(frameBrightness(image, PLACES).regions, (_, region) => {
    return region % PLACES === middle;
  });
};

/**
 * Orders places by what was measured there.
 */
const byValue = Order.mapInput(Order.Number, ({ value }: ShaftPlace) => {
  return value;
});

/**
 * The place where the least was measured.
 */
const leastPlace = (values: readonly number[]) => {
  const places = Array.map(values, (value, index): ShaftPlace => {
    return {
      place: index + 1,
      value,
    };
  });

  return Array.reduce(
    places,
    {
      place: 1,
      value: globalThis.Number.POSITIVE_INFINITY,
    },
    Order.min(byValue),
  );
};

/**
 * A place as a message names it.
 */
const named = (place: number) => {
  return `place ${place} of ${PLACES} from the top`;
};

/**
 * The shafts through the heads' images measured against the open one. Fails with `OpenShaftDark` where the open picture
 * shows no shaft in one of its places, since every share of nothing would pass or fail by its noise.
 */
export const requireShaftReport = (open: ShaftPicture, throughImages: readonly ShaftPicture[]): Result.Result<ShaftReport, OpenShaftDark> => {
  const darkest = leastPlace(open.brightness);

  if (darkest.value < LEAST_OPEN) {
    return Result.fail(
      OpenShaftDark.make({
        message: `${open.file} is ${Number.round(darkest.value, MESSAGE_DECIMALS)}/255 bright in ${named(darkest.place)}: an open shaft is at least ${LEAST_OPEN}/255 all along the middle of the picture, so place the camera beside a lit head's beam, before a dark part of the hall.`,
      }),
    );
  }

  return Result.succeed({
    open: open.brightness,
    shafts: Array.map(throughImages, ({ brightness, file }) => {
      const shares = Array.zipWith(brightness, open.brightness, (value, openValue) => {
        return value / openValue;
      });

      return {
        file,
        least: Array.reduce(
          Array.map(shares, (share) => {
            return share * LEAST_EVENNESS;
          }),
          LEAST_SHARE,
          Order.max(Order.Number),
        ),
        shares,
      };
    }),
  });
};

/**
 * A share in percent, as a message names it.
 */
const percent = (share: number) => {
  return `${Number.round(share * 100, MESSAGE_DECIMALS)} %`;
};

/**
 * Names in a sentence: `a`, `a and b`, `a, b and c`.
 */
const listed = (names: readonly [string, ...string[]]) => {
  const before = Array.initNonEmpty(names);

  if (!Array.isReadonlyArrayNonEmpty(before)) {
    return Array.lastNonEmpty(names);
  }

  return `${Array.join(before, ', ')} and ${Array.lastNonEmpty(names)}`;
};

/**
 * Nothing where the haze shows every shaft in each of its places. Fails with `ShaftsDark`, naming each picture under
 * the least share and its darkest place, where it does not.
 */
export const requireShaftsShown = (openFile: string, report: ShaftReport): Result.Result<void, ShaftsDark> => {
  const dark = Array.filterMap(report.shafts, ({ file, least, shares }) => {
    const { place, value } = leastPlace(shares);

    if (value >= least) {
      return Result.failVoid;
    }

    return Result.succeed(`${file} (${percent(value)} as bright in ${named(place)}, where at least ${percent(least)} should show)`);
  });

  if (!Array.isReadonlyArrayNonEmpty(dark)) {
    return Result.void;
  }

  return Result.fail(
    ShaftsDark.make({
      message: `${counted(dark.length, 'shaft goes', 'shafts go')} dark along the beam against the open one in ${openFile}: ${listed(dark)}. A head's image takes the same share of its beam's light at every distance.`,
    }),
  );
};
