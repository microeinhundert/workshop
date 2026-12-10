import { Command, Route, Router } from '@effect/ui';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Record, Schema } from 'effect';

import { GenerationRefSchema, SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { type ImageKey, ImageKeySchema } from '#src/shared/model/image-key.ts';
import { LibraryQuerySchema } from '#src/shared/model/library-query.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';
import { type SnapshotFilterName, type SnapshotQuery, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The search of a library URL: the library query, and the image its viewer shows, if one is open (`?image=`), which
 * the page writes as the viewer moves without leaving the page.
 */
const LIBRARY_SEARCH = {
  ...LibraryQuerySchema.fields,
  image: Schema.optionalKey(ImageKeySchema),
};

/**
 * The search of the Snapshot Finder's URL: its filters, and the snapshot its lightbox shows, if one is open
 * (`?snapshot=`), which the page writes as the lightbox moves without leaving the page. It is text, not a
 * `SnapshotIdSchema`: a pasted address whose ID is malformed still renders the page, which tells the person
 * (`snapshotAddress`), instead of the server dropping the key.
 */
const SNAPSHOTS_SEARCH = {
  ...SnapshotQuerySchema.fields,
  snapshot: Schema.optionalKey(Schema.String),
};

/**
 * The search of the URLs of the pages that list saved snapshots or collections, the favorites, the collections and one
 * collection: the snapshot the lightbox shows, if one is open (`?snapshot=`).
 */
const SNAPSHOT_LIST_SEARCH = {
  snapshot: SNAPSHOTS_SEARCH.snapshot,
};

/**
 * The Studio pages as one route table, over the URLs and query parameters of `StudioRoute`: the library at the root and
 * at `/library` with its cursor and filter, the groups listing with its cursor, a group by its generation address with
 * the image its viewer shows, if one is open (`?image=`), a result by its generation address, the connection page with
 * the notice it confirms, the connection page the server answers a key form posted without JavaScript with at the
 * form's action (`ConnectionAnswer`), and every other path. Query parameters are optional, so a value that does not
 * decode is named in `invalid` instead of making the page a 404; the server answers such a URL with a temporary
 * redirect to the URL without those keys (`routeAnswer`). Links print from it (`StudioRoute.print`), never by hand.
 */
export const StudioRoute = Route.union({
  Connection: Route.make('/connect', {
    search: {
      notice: Schema.optionalKey(Schema.String),
    },
  }),
  ConnectionAnswer: Route.make('/actions/connection'),
  Group: Route.make('/groups/:draftId/:requestId', {
    params: GenerationRefSchema.fields,
    search: {
      image: Schema.optionalKey(ImageKeySchema),
    },
  }),
  Groups: Route.make('/groups', {
    search: ListingStartSchema.fields,
  }),
  Home: Route.make('/', {
    search: LIBRARY_SEARCH,
  }),
  Library: Route.make('/library', {
    search: LIBRARY_SEARCH,
  }),
  NotFound: Route.make('/*'),
  Result: Route.make('/results/:draftId/:requestId', {
    params: GenerationRefSchema.fields,
  }),
  SnapshotCollection: Route.make('/snapshots/collections/:collectionId', {
    params: {
      collectionId: SnapshotCollectionIdSchema,
    },
    search: SNAPSHOT_LIST_SEARCH,
  }),
  SnapshotCollections: Route.make('/snapshots/collections', {
    search: SNAPSHOT_LIST_SEARCH,
  }),
  SnapshotFavorites: Route.make('/snapshots/favorites', {
    search: SNAPSHOT_LIST_SEARCH,
  }),
  Snapshots: Route.make('/snapshots', {
    search: SNAPSHOTS_SEARCH,
  }),
});

/**
 * A route whose page holds a viewer: the library routes and a group, each naming the image its viewer shows in its
 * search (`?image=`).
 */
export type ViewerRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Group' | 'Home' | 'Library';
  }
>;

/**
 * The command a page with a viewer runs to name the given image in its address, or none once its viewer closes,
 * keeping the rest of its search, so the address is the only copy of which image is open: it replaces the history
 * entry, so moving through the viewer does not fill the back button, and the new route comes back to the page as its
 * props, through the root, so the command sends nothing.
 */
export const namedImage = (route: ViewerRoute, image: ImageKey | undefined) => {
  return Router.patchSearch(StudioRoute, route, {
    image,
  }).pipe(Command.asNoop);
};

/**
 * The route of the Snapshot Finder's page, whose search holds its filters.
 */
export type SnapshotsRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Snapshots';
  }
>;

/**
 * The route of the page that lists the favorite snapshots, newest first, in the Snapshot Finder's gallery and lightbox.
 */
export type SnapshotFavoritesRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'SnapshotFavorites';
  }
>;

/**
 * The route of the page that lists the snapshots of one collection, newest first, in the Snapshot Finder's gallery and
 * lightbox.
 */
export type SnapshotCollectionRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'SnapshotCollection';
  }
>;

/**
 * The route of the page that lists the person's collections.
 */
export type SnapshotCollectionsRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'SnapshotCollections';
  }
>;

/**
 * The search patch that sets one filter to a value: the route leaves a default, or a filter without a value, out of
 * the address.
 */
const filterPatch = <Name extends SnapshotFilterName>(name: Name, value: SnapshotQuery[Name]): Router.SearchPatch<SnapshotsRoute> => {
  return Record.singleton(name, value);
};

/**
 * The command the Snapshot Finder's page runs to show one changed filter in its address: it patches only that filter,
 * so two changes issued before the route comes back both land, and a filter set back to its default, or to no value,
 * leaves the address. It replaces the history entry, and the new route comes back to the page as its props, so the
 * command sends nothing.
 */
export const filteredSnapshots = (route: SnapshotsRoute, name: SnapshotFilterName, query: SnapshotQuery) => {
  return Router.patchSearch(StudioRoute, route, filterPatch(name, query[name])).pipe(Command.asNoop);
};

/**
 * The command the Snapshot Finder's page runs to show all the filters a search runs with in its address, which the
 * person's saved defaults supplied while the address named none, so the person's first change keeps them. It
 * replaces the history entry like {@link filteredSnapshots}.
 */
export const adoptedSnapshots = (route: SnapshotsRoute, query: SnapshotQuery) => {
  return Router.patchSearch(StudioRoute, route, query).pipe(Command.asNoop);
};

/**
 * The command the Snapshot Finder's page runs to leave a collection that is gone for the list of the collections,
 * which pushes the list as a page of its own and sends nothing.
 */
export const leftCollection = () => {
  return Router.push(StudioRoute, StudioRoute.SnapshotCollections()).pipe(Command.asNoop);
};

/**
 * The command the Snapshot Finder's page runs to name the given snapshot in its address, or none once its lightbox
 * closes, keeping the filters, so the address is the only copy of which snapshot is open: it replaces the history
 * entry, so moving through the lightbox does not fill the back button, and the new route comes back to the page as
 * its props, so the command sends nothing.
 */
export const namedSnapshot = (route: SnapshotCollectionRoute | SnapshotCollectionsRoute | SnapshotFavoritesRoute | SnapshotsRoute, snapshot: SnapshotId | undefined) => {
  return Router.patchSearch(StudioRoute, route, {
    snapshot,
  }).pipe(Command.asNoop);
};
