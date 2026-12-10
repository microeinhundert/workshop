import { Function, Match } from 'effect';

import { PreviewImageModel } from '#src/shared/ui/preview-image/preview-image-messages.ts';

/**
 * What a history entry keeps of a preview: a pause before a retry is left out, since the pause it waits for is not
 * running after Back, so a preview restored mid-pause loads its image again at once.
 */
export const savedPreview = (model: typeof PreviewImageModel.Type): typeof PreviewImageModel.Type => {
  return Match.value(model.phase).pipe(
    Match.when('retrying', () => {
      return PreviewImageModel.make({
        ...model,
        phase: 'loading',
      });
    }),
    Match.whenOr('failed', 'loaded', 'loading', Function.constant(model)),
    Match.exhaustive,
  );
};

/**
 * Whether an image holds its picture already: the browser finished it, whatever sent no event to a page that was not
 * listening yet. An image that is finished without a picture is not judged, since a document without a network, such as
 * a test's, finishes every image so.
 */
export const isLoadedImage = (image: Pick<HTMLImageElement, 'complete' | 'naturalWidth'>): boolean => {
  return image.complete && image.naturalWidth > 0;
};
