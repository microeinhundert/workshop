import { Array, Console, Effect, Number, Schema } from 'effect';

import { readRawImage } from '#src/features/comparison/api/raw-image.ts';
import { type ReadImage, requireImagePair } from '#src/features/comparison/model/image-difference.ts';
import { requireShaftReport, requireShaftsShown, shaftBrightness, type ShaftPicture, ShaftReport } from '#src/features/comparison/model/shaft-brightness.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(ShaftReport, {
    space: 2,
  }),
);

/**
 * The decimals a brightness and a share are printed to.
 */
const DECIMALS = 4;

/**
 * Each of a list of numbers rounded for print.
 */
const rounded = (values: readonly number[]) => {
  return Array.map(values, (value) => {
    return Number.round(value, DECIMALS);
  });
};

/**
 * How bright a picture's shaft is along the beam.
 */
const shaftIn = ({ file, image }: ReadImage): ShaftPicture => {
  return {
    brightness: shaftBrightness(image),
    file,
  };
};

/**
 * A picture's file and its pixels.
 */
const readPicture = Effect.fnUntraced(function* (file: string) {
  const read: ReadImage = {
    file,
    image: yield* readRawImage(file),
  };

  return read;
});

/**
 * The picture of the open shaft, and those of the same shaft through an image of its head each.
 */
interface ShaftPictures {
  readonly open: string;
  readonly throughImages: readonly string[];
}

/**
 * Measures how bright the shaft through each image is against the open one, in nine places from the top of the picture
 * to its foot, and prints it as JSON. Fails with `ShaftsDark` once it has printed them where the haze does not show a
 * shaft in one of its places, with `OpenShaftDark` where the open picture shows none there, with `ImageUnreadable`
 * where a file is no image, and with `ImagesUnlike` where they are not of one size.
 */
export const compareShafts = Effect.fn('compareShafts')(function* (files: ShaftPictures) {
  const open = yield* readPicture(files.open);

  const throughImages = yield* Effect.forEach(
    files.throughImages,
    Effect.fnUntraced(function* (file) {
      const picture = yield* readPicture(file);
      yield* Effect.fromResult(requireImagePair(open, picture));

      return shaftIn(picture);
    }),
    {
      concurrency: 1,
    },
  );

  const report = yield* Effect.fromResult(requireShaftReport(shaftIn(open), throughImages));

  const text = yield* encodeReport({
    open: rounded(report.open),
    shafts: Array.map(report.shafts, ({ file, least, shares }) => {
      return {
        file,
        least: Number.round(least, DECIMALS),
        shares: rounded(shares),
      };
    }),
  });

  yield* Console.log(text);
  yield* Effect.fromResult(requireShaftsShown(open.file, report));
});
