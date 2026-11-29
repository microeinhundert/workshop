import { Subscription } from '@effect/ui';
import { Equal, Option, Stream } from 'effect';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { keyAt, type ViewerPlace, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * The key the address must name once settled images no longer hold the image it names: the image that took its
 * place, or none once no image is left; nothing while the address names no image or one the images hold.
 */
const followedKey = (place: ViewerPlace, images: readonly ViewerImage[]) => {
  const shown = Option.flatMap(viewerPosition(place, images), (position) => {
    return keyAt(images, position);
  });

  return Option.filter(Option.as(place.key, shown), (key) => {
    return !Equal.equals(key, place.key);
  });
};

/**
 * The image that took the place of the one the address names once the settled images of a page no longer hold it, or
 * none once no image is left, as one message (`replaced`) keyed on the image named and the one that follows it;
 * nothing while the images hold the named image. Subscriptions never run on the server, so the address is corrected
 * only in the browser, where the issuer of the correction runs.
 */
export const replacedImage = <Msg>(place: ViewerPlace, images: readonly ViewerImage[], replaced: (image: ImageKey | undefined) => Msg) => {
  return Option.map(followedKey(place, images), (followed) => {
    return Subscription.make('replaced-image', [Option.getOrNull(place.key), Option.getOrNull(followed)], ([, image]) => {
      return Stream.make(replaced(Option.getOrUndefined(Option.fromNullOr(image))));
    });
  });
};
