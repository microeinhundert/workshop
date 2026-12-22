import { Console, Effect, Path, Schema } from 'effect';

import { readImage } from '#src/features/comparison/api/raw-image.ts';
import { type ReadImage, requireImagePair } from '#src/features/comparison/model/image-difference.ts';
import { requireShaftReport, requireShaftsShown, shaftPicture, ShaftReport } from '#src/features/comparison/model/shaft-brightness.ts';

/**
 * Encodes a report as its JSON text, indented by two spaces.
 */
const encodeReport = Schema.encodeEffect(
  Schema.fromJsonString(ShaftReport, {
    space: 2,
  }),
);

/**
 * The picture of the open shaft, and those of the same shaft through an image of its head each.
 */
interface ShaftPictures {
  readonly open: string;
  readonly throughImages: readonly string[];
}

/**
 * Measures how bright the shaft through each image is against the open one, at nine stations from the top of the
 * picture to its foot, and prints it as JSON with the verdict on each. Fails with `ShaftsDark` once it has printed them
 * where the haze does not show a shaft all along, with `OpenShaftDark` or `OpenShaftOffCentre` where the open picture
 * shows none to measure against, with `ImageUnreadable` where a file is no image, and with `ImagesUnlike` where they
 * are not of one size.
 */
export const compareShafts = Effect.fn('compareShafts')(function* (files: ShaftPictures) {
  const path = yield* Path.Path;

  /**
   * The shaft a picture shows, by the picture's name.
   */
  const measured = ({ file, image }: ReadImage) => {
    return shaftPicture({
      file: path.basename(file),
      image,
    });
  };

  const open = yield* readImage(files.open);

  const throughImages = yield* Effect.forEach(
    files.throughImages,
    Effect.fnUntraced(function* (file) {
      const picture = yield* readImage(file);
      yield* Effect.fromResult(requireImagePair(open, picture));

      return measured(picture);
    }),
    {
      concurrency: 1,
    },
  );

  const report = yield* Effect.fromResult(requireShaftReport(measured(open), throughImages));
  const text = yield* encodeReport(report);

  yield* Console.log(text);
  yield* Effect.fromResult(requireShaftsShown(report));
});
