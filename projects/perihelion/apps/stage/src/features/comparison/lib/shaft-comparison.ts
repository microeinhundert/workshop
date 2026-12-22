import { Console, Effect, Path, Schema } from 'effect';

import { decodeImage } from '#src/features/comparison/api/raw-image.ts';
import { requireImagePair } from '#src/features/comparison/model/image-difference.ts';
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
 * picture to its foot, and prints it as JSON with the verdict on each, every picture under its file's own name. Fails
 * with `ShaftsDark` once it has printed them where the haze does not show a shaft all along; and before it prints
 * anything with `OpenShaftDark`, `OpenShaftOffCentre` or `ShaftPictureTooSmall` where the open picture shows none to
 * measure against, with `ShaftBrighterThanOpen` where one outshines it, with `ImageUnreadable` where a file is no
 * image, and with `ImagesUnlike` where they are not of one size.
 */
export const compareShafts = Effect.fn('compareShafts')(function* ({ open, throughImages }: ShaftPictures) {
  const path = yield* Path.Path;
  const openImage = yield* decodeImage(open, path.basename(open));

  const pictures = yield* Effect.forEach(
    throughImages,
    Effect.fnUntraced(function* (file) {
      const image = yield* decodeImage(file, path.basename(file));
      yield* Effect.fromResult(requireImagePair(openImage, image));

      return shaftPicture(image);
    }),
    {
      concurrency: 1,
    },
  );

  const report = yield* Effect.fromResult(requireShaftReport(shaftPicture(openImage), pictures));
  const text = yield* encodeReport(report);

  yield* Console.log(text);
  yield* Effect.fromResult(requireShaftsShown(report));
});
