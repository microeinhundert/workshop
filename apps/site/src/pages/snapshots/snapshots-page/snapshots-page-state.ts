import type { Component } from '@effect/ui';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import type { Clipboard } from '@studio/ui/shared/ui/clipboard/clipboard.ts';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Array, Effect, Function, Option, Predicate, Schema, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import type { SnapshotChoice } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import type { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { namedSnapshotId, snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';
import { statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotFavorite, type SnapshotPreferences, SnapshotPreferencesSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { toggledFavorite } from '#src/features/snapshots/model/snapshot-favorite-choice.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { isSameQuery, searchedQuery } from '#src/features/snapshots/model/snapshot-searched-query.ts';
import { undoRejectionToastId } from '#src/features/snapshots/model/snapshot-undo-toast.ts';
import { favoriteOf, withoutRejected } from '#src/features/snapshots/model/snapshot-visible.ts';
import type { SnapshotFilterChange } from '#src/features/snapshots/ui/snapshot-filters/snapshot-filters.ts';
import { galleryItems } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageMessage, type SnapshotsPageModel, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { type CallFailure, settleCall } from '#src/shared/model/call-failure.ts';
import { adoptedSnapshots, filteredSnapshots, StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * Whether two sets of saved defaults are the same.
 */
const isSamePreferences = Schema.toEquivalence(SnapshotPreferencesSchema);

/**
 * Whether the route is the favorites page's.
 */
export const isFavoritesRoute = Predicate.isTagged('SnapshotFavorites');

/**
 * The results of the page's queries, as its `update` and `view` read them.
 */
export interface SnapshotsPageResults {
  readonly favorites: AsyncResult.AsyncResult<typeof ListSnapshotFavorites.success.Type, CallFailure>;
  readonly preferences: AsyncResult.AsyncResult<typeof ReadSnapshotPreferences.success.Type, CallFailure>;
  readonly rejections: AsyncResult.AsyncResult<typeof ListSnapshotRejections.success.Type, CallFailure>;
  readonly snapshots: AsyncResult.AsyncResult<Component.InfiniteData<typeof SearchSnapshots>, CallFailure>;
}

/**
 * The search defaults once they are known: the person's, or the filters' own when they could not be read, so a search
 * never waits on a failure. None while they load.
 */
export const preferencesOf = (result: SnapshotsPageResults['preferences']): Option.Option<SnapshotPreferences> => {
  if (AsyncResult.isFailure(result)) {
    return Option.some(DEFAULT_SNAPSHOT_PREFERENCES);
  }

  return AsyncResult.value(result);
};

/**
 * The favorites saved so far, newest first; none while they load or when they could not be read.
 */
export const favoritesOf = (result: SnapshotsPageResults['favorites']): readonly SnapshotFavorite[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('favorites'),
  });
};

/**
 * The ids of the snapshots the person rejected; none while they load or when they could not be read.
 */
export const rejectedIdsOf = (result: SnapshotsPageResults['rejections']): readonly SnapshotId[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('ids'),
  });
};

/**
 * The snapshots the page shows in the order it shows them, without those the person rejected: the favorites on the
 * favorites page, the gallery's pages otherwise.
 */
export const shownSnapshots = (isFavorites: boolean, results: SnapshotsPageResults): readonly Snapshot[] => {
  const rejected = rejectedIdsOf(results.rejections);

  if (isFavorites) {
    return withoutRejected(Array.map(favoritesOf(results.favorites), Struct.get('snapshot')), rejected);
  }

  return withoutRejected(galleryItems(results.snapshots), rejected);
};

/**
 * The filters the address names: its search but the snapshot its lightbox shows; the filters' defaults on the favorites
 * page, whose address names none.
 */
export const addressQuery = (props: typeof SnapshotsPageProps.Type): SnapshotQuery => {
  if (isFavoritesRoute(props.route)) {
    return DEFAULT_SNAPSHOT_QUERY;
  }

  return Struct.omit(props.route.search, ['snapshot']);
};

/**
 * The filters the search runs with: the address's, or the person's saved defaults while it names none
 * (`searchedQuery`); the address's while the defaults load, which the page's search waits for, so its filters show
 * meanwhile.
 */
export const shownQuery = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults): SnapshotQuery => {
  const address = addressQuery(props);

  return Option.getOrElse(
    searchedQuery({
      address,
      isTouched: model.isTouched,
      preferences: preferencesOf(results.preferences),
    }),
    Function.constant(address),
  );
};

/**
 * Whether the filters the search runs with, but its free text, are the defaults the person saved.
 */
export const isSavedAsDefaults = (query: SnapshotQuery, results: SnapshotsPageResults) => {
  return Option.exists(preferencesOf(results.preferences), (preferences) => {
    return isSamePreferences(preferences, Struct.omit(query, ['text']));
  });
};

/**
 * The filters the search runs with, none on the favorites page, which searches nothing, and while the defaults load for
 * an address that names no filter.
 */
export const searchedQueryOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: Pick<SnapshotsPageResults, 'preferences'>): Option.Option<SnapshotQuery> => {
  if (isFavoritesRoute(props.route)) {
    return Option.none();
  }

  return searchedQuery({
    address: addressQuery(props),
    isTouched: model.isTouched,
    preferences: preferencesOf(results.preferences),
  });
};

/**
 * The favorite saved under the snapshot the lightbox shows, none while it shows none or the snapshot is no favorite.
 */
export const placeFavorite = (place: { readonly id: Option.Option<SnapshotId> }, results: Pick<SnapshotsPageResults, 'favorites'>) => {
  return Option.flatMap(place.id, (id) => {
    return favoriteOf(favoritesOf(results.favorites), id);
  });
};

/**
 * What the page knows of its lightbox, from its address, its Model and the snapshots it shows.
 */
export const placeOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults) => {
  return lightboxPlace({
    address: namedSnapshotId(snapshotAddress(props.route.search.snapshot)),
    remembered: model.shown,
    snapshots: shownSnapshots(isFavoritesRoute(props.route), results),
  });
};

/**
 * The title of the page the route names.
 */
export const pageTitle = (route: typeof SnapshotsPageProps.Type.route) => {
  if (isFavoritesRoute(route)) {
    return 'Favorite snapshots';
  }

  return 'Snapshots';
};

/**
 * The toast that tells a snapshot was rejected and offers to undo it.
 */
export const rejectedToast = (id: SnapshotId) => {
  return Toasts.show({
    id: ToastIdSchema.make(undoRejectionToastId(id)),
    message: 'Snapshot rejected',
    tone: 'undo',
  });
};

/**
 * The id of the toast that says whether the last copy of a snapshot ID worked: a new copy replaces it.
 */
const COPY_TOAST = ToastIdSchema.make('snapshot-id-copy');

/**
 * The toast that says whether a snapshot's ID was copied, or asks the person to copy it by hand.
 */
export const copyToast = (isCopied: boolean) => {
  if (isCopied) {
    return Toasts.show({
      id: COPY_TOAST,
      message: 'Snapshot ID copied',
      tone: 'success',
    });
  }

  return Toasts.show({
    id: COPY_TOAST,
    message: 'The ID could not be copied. Select it and copy it by hand.',
    tone: 'failure',
  });
};

/**
 * The Model of a page that starts a visit on the path of a route: no save of a rating or notes under way, no filter
 * touched and no snapshot remembered.
 */
export const initialModel = (route: typeof StudioRoute.Type): typeof SnapshotsPageModel.Type => {
  return {
    assessments: {},
    isTouched: false,
    path: StudioRoute.printPath(route),
    shown: Option.none(),
  };
};

/**
 * What the Subscription's report of the path the page shows changes in the Model: nothing while it is the path the
 * Model holds, as on a mount that history restored, else a visit of its own with the new path: no filter touched, no
 * snapshot remembered.
 */
export const pathChange = (model: typeof SnapshotsPageModel.Type, path: string): Partial<typeof SnapshotsPageModel.Type> => {
  if (path === model.path) {
    return {};
  }

  return {
    isTouched: false,
    path,
    shown: Option.none(),
  };
};

/**
 * The Model history saves: the page's own, but for the saves of ratings and notes, whose runs a Back or a reload does
 * not restore, so no snapshot shows as saving for good.
 */
export const restoredSnapshotsPageModel = (model: typeof SnapshotsPageModel.Type): typeof SnapshotsPageModel.Type => {
  return {
    ...model,
    assessments: {},
  };
};

/**
 * What the lightbox is given: where it is, the favorite saved under the snapshot it shows and how the last save of its
 * rating and notes stands.
 */
export const lightboxProps = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults) => {
  const place = placeOf(props, model, results);

  return {
    ...place,
    assessment: statusOfRun(model.assessments, place.id),
    favorite: placeFavorite(place, results),
    licenceMode: shownQuery(props, model, results).licenceMode,
    path: StudioRoute.printPath(props.route),
  };
};

/**
 * The toast that tells a save of a favorite, a rejection or the search defaults failed: a new one replaces it.
 */
export const choiceFailureToast = (message: string) => {
  return Toasts.show({
    id: ToastIdSchema.make('snapshot-choice-failure'),
    message,
    tone: 'failure',
  });
};

/**
 * The toast a save of a choice ends with: why it failed, or the offer to undo a rejection that was saved; none for
 * another choice that was saved.
 */
export const choiceToast = (choice: SnapshotChoice, failure: Option.Option<string>) => {
  return Option.match(failure, {
    onNone: () => {
      if (!Predicate.isTagged(choice, 'Rejection') || !choice.isRejected) {
        return Option.none();
      }

      return Option.some(rejectedToast(choice.id));
    },
    onSome: (message) => {
      return Option.some(choiceFailureToast(message));
    },
  });
};

/**
 * What a save of a choice ends with, for the page's messages: the choice that was saved, and the message of the failure
 * that ended it, none when it succeeded.
 */
export const settledChoice = (choice: SnapshotChoice) => {
  return settleCall({
    onFailure: (message) => {
      return SnapshotsPageMessage.CompletedSaveSnapshotChoice({
        choice,
        failure: Option.some(message),
      });
    },
    onSuccess: () => {
      return SnapshotsPageMessage.CompletedSaveSnapshotChoice({
        choice,
        failure: Option.none(),
      });
    },
  });
};

/**
 * What a press of the favorite control of a snapshot chooses on the page: no favorite for one that is saved, else a
 * favorite with the record the page shows of it, none for a snapshot the page does not show.
 */
export const favoriteChoiceOf = (id: SnapshotId, props: typeof SnapshotsPageProps.Type, results: SnapshotsPageResults) => {
  return toggledFavorite(id, {
    favorites: favoritesOf(results.favorites),
    snapshots: shownSnapshots(isFavoritesRoute(props.route), results),
  });
};

/**
 * Puts a snapshot's ID on the clipboard and answers with the page's message for whether it worked: a refused write is
 * no failure of the page, it asks the person to copy the ID by hand.
 */
export const copiedId = (clipboard: Pick<Clipboard['Service'], 'writeText'>, id: SnapshotId) => {
  return clipboard.writeText(id).pipe(
    Effect.as(SnapshotsPageMessage.SucceededCopySnapshotId()),
    Effect.catchTag('ClipboardRefused', () => {
      return Effect.succeed(SnapshotsPageMessage.FailedCopySnapshotId());
    }),
  );
};

/**
 * The snapshot the lightbox shows once a rejection moved it: the one it moved to, or none when it closed, else the one
 * it showed.
 */
export const shownAfterReject = (shown: Option.Option<SnapshotId>, moved: Option.Option<Option.Option<SnapshotId>>) => {
  return Option.match(moved, {
    onNone: Function.constant(shown),
    onSome: Function.identity,
  });
};

/**
 * What the page's `update` knows of itself: its props, its Model and the results of its queries.
 */
export interface SnapshotsPageContext {
  readonly model: typeof SnapshotsPageModel.Type;
  readonly props: typeof SnapshotsPageProps.Type;
  readonly results: SnapshotsPageResults;
}

/**
 * The command that writes a changed filter to the address, none on the favorites page, whose address holds no filter:
 * all the filters the search runs with while the person's saved defaults stand in for an address that names none, so
 * the first change keeps them, and the changed filter alone otherwise.
 */
export const filterWrite = (page: SnapshotsPageContext, change: SnapshotFilterChange) => {
  const { model, props, results } = page;
  const { route } = props;

  if (isFavoritesRoute(route)) {
    return Option.none();
  }

  const shown = shownQuery(props, model, results);
  const changed = withChoice(shown, change.name, change.value);

  if (!isSameQuery(shown, addressQuery(props))) {
    return Option.some(adoptedSnapshots(route, changed));
  }

  return Option.some(filteredSnapshots(route, change.name, changed));
};

/**
 * What the page's body is given: the filters the search runs with, whether they are the person's saved defaults, the
 * results of the page's queries and its route.
 */
export const bodyProps = (props: typeof SnapshotsPageProps.Type, results: SnapshotsPageResults, query: SnapshotQuery) => {
  return {
    isSavedAsDefaults: isSavedAsDefaults(query, results),
    query,
    results,
    route: props.route,
  };
};
