import { Array, Function, Number, Option, Order, pipe, Result, Schema } from 'effect';

import { OpenShaftDark, OpenShaftOffCentre, ShaftsDark } from '#src/features/comparison/model/comparison-failures.ts';
import { frameBrightness } from '#src/features/comparison/model/frame-steps.ts';
import type { ReadImage } from '#src/features/comparison/model/image-difference.ts';
import { counted } from '#src/shared/model/counted.ts';
import { percentile } from '#src/shared/model/percentile.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The stations a shaft is measured at from the top of its picture to its foot, and the columns the picture is cut into:
 * the shaft stands in the middle one, the hall behind it in the others.
 */
const STATIONS = 9;

/**
 * The decimals every brightness and share is measured, judged and printed to, so the verdict can be read off the print.
 */
const PLACES = 4;

/**
 * The decimals a percentage is named to in a message: those of the share it stands for.
 */
const PERCENT_PLACES = PLACES - 2;

/**
 * The least share of the open shaft's light a shaft through an image keeps at any station: four fifths of what the
 * darkest image of the heads' two gobo wheels, the first of the rotating one, was measured to leave at its darkest
 * station (0.0997, captures of all twelve from the README's camera). The next darkest left 0.144.
 */
const LEAST_SHARE = 0.08;

/**
 * The least part of a shaft's own median share it keeps at every station. An image takes the same share of its beam's
 * light at every distance, so the share stays even along the shaft: one that falls under a half of the median loses
 * light on the way. The picture's tone curve and the image's shape move it by less.
 */
const LEAST_EVENNESS = 0.5;

/**
 * The least light of the open shaft at a station, in 255ths, that a shaft through an image is measured against: fifty
 * times what two captures of one moment differ by.
 */
const LEAST_OPEN = 5;

/**
 * How many times as bright as anything beside it the open shaft stands at every station. Twice puts at least two thirds
 * of a beam that reaches into the next column in the middle one, and refuses a hall as bright as its beam.
 */
const LEAST_CONTRAST = 2;

/**
 * What a picture shows at one station of its shaft, in 255ths: its middle column, the brightest of the others, and the
 * shaft's own light, the middle less the hall behind it, which the median of the others stands for.
 */
interface Station {
  readonly beside: number;
  readonly light: number;
  readonly middle: number;
}

/**
 * A picture of a shaft: its file, its size and its stations from the top to the foot.
 */
interface ShaftPicture {
  readonly file: string;
  readonly height: number;
  readonly stations: readonly [Station, ...Station[]];
  readonly width: number;
}

/**
 * How bright the shafts through the heads' images are against the open one at each station from the top of the picture
 * to its foot: what `compare shafts` prints. The open shaft's light is in 255ths, the others' a share of it. A shaft is
 * shown where every share is at least its `least`; `darkest` is the station of the least share, counted from 1.
 */
export const ShaftReport = Schema.Struct({
  height: Schema.Int,
  open: Schema.Struct({
    file: Schema.String,
    light: Schema.NonEmptyArray(Schema.Finite),
  }),
  shafts: Schema.Array(
    Schema.Struct({
      darkest: Schema.Int,
      file: Schema.String,
      isShown: Schema.Boolean,
      least: Schema.Finite,
      shares: Schema.NonEmptyArray(Schema.Finite),
    }),
  ),
  width: Schema.Int,
});

/**
 * How bright the shafts through the heads' images are against the open one.
 */
export type ShaftReport = typeof ShaftReport.Type;

/**
 * One station, counted from 1 at the top of the picture, and what was measured there.
 */
interface Measured {
  readonly station: number;
  readonly value: number;
}

/**
 * Orders stations by what was measured there; of two alike the upper one comes first.
 */
const byValue = Order.mapInput(Order.Number, ({ value }: Measured) => {
  return value;
});

/**
 * The station where the least was measured.
 */
const leastStation = (values: readonly [number, ...number[]]) => {
  const stations = Array.map(values, (value, index): Measured => {
    return {
      station: index + 1,
      value,
    };
  });

  return Array.min(stations, byValue);
};

/**
 * The median of a list of numbers.
 */
const medianOf = (values: readonly number[]) => {
  return pipe(percentile(Array.sort(values, Order.Number), 50), Option.getOrElse(Function.constant(0)));
};

/**
 * Measures the shaft a picture shows in its middle column.
 */
export const shaftPicture = ({ file, image }: ReadImage): ShaftPicture => {
  const { regions } = frameBrightness(image, STATIONS);
  const middleColumn = Math.floor(STATIONS / 2);

  return {
    file,
    height: image.height,
    stations: Array.makeBy(STATIONS, (row): Station => {
      const columns = Array.take(Array.drop(regions, row * STATIONS), STATIONS);
      const middle = columns[middleColumn] ?? 0;
      const others = Array.remove(columns, middleColumn);

      return {
        beside: Array.max(Array.append(others, 0), Order.Number),
        light: Number.round(Number.max(middle - medianOf(others), 0), PLACES),
        middle,
      };
    }),
    width: image.width,
  };
};

/**
 * A station as a message names it.
 */
const named = (station: number) => {
  return `place ${station} of ${STATIONS} from the top`;
};

/**
 * The light of the open shaft at each station. Fails with `OpenShaftDark` where it shows too little at one to measure
 * against, and with `OpenShaftOffCentre` where something beside the middle is nearly as bright: every share of what is
 * no shaft would pass or fail by the hall around it.
 */
const requireOpenLight = ({ file, stations }: ShaftPicture): Result.Result<readonly [number, ...number[]], OpenShaftDark | OpenShaftOffCentre> => {
  const light = Array.map(stations, (station) => {
    return station.light;
  });

  const darkest = leastStation(light);

  if (darkest.value < LEAST_OPEN) {
    return Result.fail(
      OpenShaftDark.make({
        message: `${file} shows an open shaft of ${darkest.value}/255 in ${named(darkest.station)}: it is at least ${LEAST_OPEN}/255 all along the middle of the picture, so place the camera beside a lit head's beam, before a dark part of the hall.`,
      }),
    );
  }

  const crowded = Array.filterMap(stations, ({ beside, middle }, index) => {
    if (middle >= LEAST_CONTRAST * beside) {
      return Result.failVoid;
    }

    return Result.succeed(`${Number.round(middle, PLACES)}/255 bright in the middle of ${named(index + 1)} and ${Number.round(beside, PLACES)}/255 beside it`);
  });

  if (Array.isReadonlyArrayNonEmpty(crowded)) {
    return Result.fail(
      OpenShaftOffCentre.make({
        message: `${file} is ${Array.headNonEmpty(crowded)}: the open shaft stands in the middle of the picture, at least ${LEAST_CONTRAST} times as bright as anything beside it, so point the camera at the beam, before a dark part of the hall.`,
      }),
    );
  }

  return Result.succeed(light);
};

/**
 * One shaft through an image measured against the open one's light, and whether the haze shows it all along.
 */
const measuredAgainst = (open: readonly [number, ...number[]]) => {
  return ({ file, stations }: ShaftPicture) => {
    const shares = Array.zipWith(stations, open, ({ light }, openLight) => {
      return Number.round(light / openLight, PLACES);
    });

    const darkest = leastStation(shares);
    const least = Number.round(Number.max(LEAST_SHARE, LEAST_EVENNESS * medianOf(shares)), PLACES);

    return {
      darkest: darkest.station,
      file,
      isShown: darkest.value >= least,
      least,
      shares,
    };
  };
};

/**
 * The shafts through the heads' images measured against the open one. Fails with `OpenShaftDark` or
 * `OpenShaftOffCentre` where the open picture shows no shaft to measure against.
 */
export const requireShaftReport = (open: ShaftPicture, throughImages: readonly ShaftPicture[]): Result.Result<ShaftReport, OpenShaftDark | OpenShaftOffCentre> => {
  return Result.map(requireOpenLight(open), (light) => {
    return {
      height: open.height,
      open: {
        file: open.file,
        light,
      },
      shafts: Array.map(throughImages, measuredAgainst(light)),
      width: open.width,
    };
  });
};

/**
 * A share in percent, as a message names it.
 */
const percent = (share: number) => {
  return `${Number.round(share * 100, PERCENT_PLACES)} %`;
};

/**
 * Nothing where the haze shows every shaft all along. Fails with `ShaftsDark`, naming each picture it does not, its
 * darkest station and what should show there, where it does not.
 */
export const requireShaftsShown = ({ open, shafts }: ShaftReport): Result.Result<void, ShaftsDark> => {
  const dark = Array.filterMap(shafts, ({ darkest, file, isShown, least, shares }) => {
    if (isShown) {
      return Result.failVoid;
    }

    return Result.succeed(`${file} (${percent(shares[darkest - 1] ?? 0)} as bright in ${named(darkest)}, where at least ${percent(least)} should show)`);
  });

  if (!Array.isReadonlyArrayNonEmpty(dark)) {
    return Result.void;
  }

  return Result.fail(
    ShaftsDark.make({
      message: `${counted(dark.length, 'shaft goes', 'shafts go')} dark along the beam against the open one in ${open.file}: ${spokenList(dark)}. A head's image takes the same share of its beam's light at every distance.`,
    }),
  );
};
