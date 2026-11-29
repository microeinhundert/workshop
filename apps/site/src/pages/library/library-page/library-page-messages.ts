import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { LibraryQuerySchema } from '#src/features/generations/model/library-query.ts';
import { ListingAnswersSchema } from '#src/features/generations/ui/listing-answers.ts';
import { type ImageKey, ImageKeySchema } from '#src/features/results/model/viewer-image.ts';

/**
 * What the library page is told: the listing query of its filter wrote a result, an image of the page was opened in
 * the viewer at its position, the image its address names left the settled listing for the image that took its place,
 * or none, the viewer was moved to the image at another position, and the viewer asked to close. A settled page after the first one swaps in under a view transition, so an image that left the listing fades
 * out while the others glide to their new places; the browser host skips it under reduced motion.
 */
export const LibraryPageMessage = UiSchema.TaggedEnum({
  ChangedImages: {},
  OpenedImage: {
    index: Schema.Int,
  },
  ReplacedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedCloseViewer: {},
  ShowedViewer: {
    index: Schema.Int,
  },
});

/**
 * What the library page asks of the page that holds its address: to name the image the viewer shows (`?image=`), or
 * none once the viewer closes, so the address is the only copy of which image is open.
 */
export const LibraryPageEvents = UiSchema.TaggedEnum({
  RequestedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
});

/**
 * Props of the library page: the library query its URL names, where its page starts and the filter of the images it
 * shows, if any, and the image its address opens in the viewer, if any.
 */
export const LibraryPageProps = Schema.Struct({
  image: Schema.optionalKey(ImageKeySchema),
  query: LibraryQuerySchema,
});

/**
 * The library page's UI state: how often its listing query has answered with a page, `never`, `once` or `again`, the
 * library query of the page its listing holds or first fetches (`heldQuery`), so a press on a page held while another
 * query's page loads is told apart from one on the page the query names, and the position the viewer last showed an
 * image at (`shownAt`), never a copy of it: the address names the image. The images of the first page shown are simply
 * there; an image that joins a later one rises into place. A closed viewer keeps its position, so it shows its images
 * while its close plays out, and the neighbour of an image that left the listing takes its place.
 */
export const LibraryPageModel = Schema.Struct({
  heldQuery: LibraryQuerySchema,
  listed: ListingAnswersSchema,
  shownAt: Schema.Option(Schema.Int),
});

/**
 * The request that the page's address name the given image, or none.
 */
export const requestedImage = (image: ImageKey | undefined) => {
  return LibraryPageEvents.RequestedImage({
    image,
  });
};

/**
 * The request that the address name the image that took the place of the one it names.
 */
export const replacedWith = (image: ImageKey | undefined) => {
  return LibraryPageMessage.ReplacedImage({
    image,
  });
};

/**
 * The page's message for the image of the listing at the given position.
 */
export const openedAt = (index: number) => {
  return LibraryPageMessage.OpenedImage({
    index,
  });
};
