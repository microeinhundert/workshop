import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { SnapshotPage } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import { Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { type CollectionMark, collectionMarks } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import { favoritesOf } from '#src/features/snapshots/model/snapshot-query-values.ts';
import { coverageOf } from '#src/features/snapshots/model/snapshot-scan.ts';
import { NO_SEARCH_NOTICES, searchNoticesOf } from '#src/features/snapshots/model/snapshot-search-notices.ts';
import { favoriteOf } from '#src/features/snapshots/model/snapshot-visible.ts';
import type { SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { placeOf, shownQuery, type SnapshotsPageResults, type SnapshotsPageUpdate } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * The favorite saved under the snapshot the lightbox shows, none while it shows none or the snapshot is no favorite.
 */
export const placeFavorite = (place: { readonly id: Option.Option<SnapshotId> }, results: Pick<SnapshotsPageResults, 'favorites'>) => {
  return Option.flatMap(place.id, (id) => {
    return favoriteOf(favoritesOf(results.favorites), id);
  });
};

/**
 * The collections marked with whether the snapshot of an id is in them; none while they load or when they could not be
 * read.
 */
export const collectionMarksOf = (results: Pick<SnapshotsPageResults, 'collections' | 'memberships'>, id: Option.Option<SnapshotId>): readonly CollectionMark[] => {
  const collections = Option.map(AsyncResult.value(results.collections), Struct.get('collections'));
  const memberships = Option.map(AsyncResult.value(results.memberships), Struct.get('memberships'));

  return collectionMarks(Option.getOrElse(collections, Function.constant([])), Option.getOrElse(memberships, Function.constant([])), id);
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
    collections: collectionMarksOf(results, place.id),
    favorite: placeFavorite(place, results),
    licenceMode: shownQuery(props, model, results).licenceMode,
    path: StudioRoute.printPath(props.route),
  };
};

/**
 * The pages a search holds, as far as their notices read them: their scans.
 */
interface ScannedPages {
  readonly pages: readonly Pick<SnapshotPage, 'scan'>[];
}

/**
 * What the gallery's search says about itself over the pages it holds; nothing while it has no page.
 */
export const galleryNotices = (result: AsyncResult.AsyncResult<ScannedPages, unknown>) => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant(NO_SEARCH_NOTICES),
    onSome: (data) => {
      return searchNoticesOf(coverageOf(data.pages));
    },
  });
};

/**
 * What the page's body is given: the filters the search runs with, the
 * collection the page last saw made, the results of the page's queries and its route.
 */
export const bodyProps = (page: SnapshotsPageUpdate, query: SnapshotQuery) => {
  return {
    lastCreatedId: page.model.lastCreatedId,
    query,
    results: page.queries,
    route: page.props.route,
  };
};
