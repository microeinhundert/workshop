import { UiSchema } from '@effect/ui';
import { type DateTime, Schema } from 'effect';

import { OpenerTileSchema } from '#src/features/results/model/viewer-place.ts';
import { ViewerZoneSchema } from '#src/shared/client/viewer-zone.ts';
import { type ImageKey, ImageKeySchema, ImageKeysSchema } from '#src/shared/model/image-key.ts';
import { LibraryQuerySchema } from '#src/shared/model/library-query.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ListingAnswersSchema } from '#src/shared/ui/listing-answers.ts';

/**
 * What the library page is told: the listing query of its filter wrote a result, an image of the page was opened in the
 * viewer at its position, the image its address names left the settled listing for the image that took its place, or
 * none, the viewer was moved to the image at another position, the viewer asked to close and its close played out, the
 * browser told the viewer's time zone, the search field was submitted with the words typed into it, and "Try again" was
 * pressed after the listing failed, "Select" was pressed, which starts selecting images or ends it, the selection's bar
 * said that selecting is done or failed (a run of it died), and it a download or a deletion of the selected images
 * started or ended, and a deletion ended with the images it deleted. A settled page after the first one swaps in under
 * a view transition, so an image that left the listing fades out while the others glide to their new places; the
 * browser host skips it under reduced motion.
 */
export const LibraryPageMessage = UiSchema.TaggedEnum({
  ChangedBusySelected: {
    isBusy: Schema.Boolean,
  },
  ChangedImages: {},
  ClickedRetry: {},
  ClosedViewer: {},
  DeletedSelected: {
    deleted: ImageKeysSchema,
  },
  EndedSelected: {},
  FailedSelection: {},
  OpenedImage: {
    index: Schema.Int,
  },
  ReplacedImage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedCloseViewer: {},
  ResolvedZone: {
    zone: Schema.TimeZone,
  },
  ShowedViewer: {
    index: Schema.Int,
  },
  SubmittedSearch: {
    search: Schema.String,
  },
  ToggledSelecting: {},
});

/**
 * The routes of the library page: the root and `/library`, both with the library query and the image its viewer
 * shows, if one is open, in their search.
 */
export const LibraryPageRoute = StudioRoute.subset(['Home', 'Library']);

/**
 * Props of the library page: its whole route, whose search names the library query, where its page starts and the
 * filter of the images it shows, if any, and the image its viewer shows, if any, which the page writes itself with
 * `Router.patchSearch` (`namedImage`), so the address is the only copy of it.
 */
export const LibraryPageProps = Schema.Struct({
  route: LibraryPageRoute,
});

/**
 * The library page's UI state: how often its listing query has answered with a page, `never`, `once` or `again`, the
 * library query of the page its listing holds or first fetches (`heldQuery`), so a press on a page held while another
 * query's page loads is told apart from one on the page the query names, and the position the viewer last showed an
 * image at (`shownAt`), never a copy of it: the address names the image, and the image whose tile opened the viewer
 * (`opener`, with whether the viewer is closing), which the grid keeps drawn until the viewer's close has played out so
 * its close gives focus back to that tile, and how many times the viewer opened, moved to another image or was asked to
 * close (`opening`), which makes each of them a new request to keep that tile in range, whether a download or a
 * deletion of them runs (`isSelectionBusy`), which Select must not cut off, the keys of the images selected while the
 * page selects images (`selection`, none while it does not), and the viewer's time zone (`zone`), which the dates and
 * day sections are told in once the browser knows it. The images of the first page shown are simply there; an image
 * that joins a later one rises into place. A closed viewer keeps its position, so it shows its images while its close
 * plays out, and the neighbour of an image that left the listing takes its place.
 */
export const LibraryPageModel = Schema.Struct({
  heldQuery: LibraryQuerySchema,
  isSelectionBusy: Schema.Boolean,
  listed: ListingAnswersSchema,
  opener: Schema.Option(OpenerTileSchema),
  opening: Schema.Int,
  selection: Schema.Option(ImageKeysSchema),
  shownAt: Schema.Option(Schema.Int),
  zone: ViewerZoneSchema,
});

/**
 * The request that the address name the image that took the place of the one it names.
 */
export const replacedWith = (image: ImageKey | undefined) => {
  return LibraryPageMessage.ReplacedImage({
    image,
  });
};

/**
 * The page's message for the viewer's time zone, as the browser told it.
 */
export const resolvedZone = (zone: DateTime.TimeZone) => {
  return LibraryPageMessage.ResolvedZone({
    zone,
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

/**
 * The page's message for the words typed into the search field when it was submitted.
 */
export const submittedSearch = (search: string) => {
  return LibraryPageMessage.SubmittedSearch({
    search,
  });
};
