import type { Html } from '@effect/ui/html';
import { Function, Option, Predicate } from 'effect';

import { StudioAppMessage, type StudioAppProps } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { connectionPageProps, type GroupRoute, groupsPageProps, type GroupsRoute, type LibraryRoute, resultPageProps, type ResultRoute } from '#src/app/ui/studio-page-props.ts';
import { ConnectionPage } from '#src/pages/connect/connection-page/connection-page.ts';
import { GroupPage } from '#src/pages/groups/group-page/group-page.ts';
import { GroupsPage } from '#src/pages/groups/groups-page/groups-page.ts';
import { LibraryPage } from '#src/pages/library/library-page/library-page.ts';
import { ResultPage } from '#src/pages/results/result-page/result-page.ts';
import { SnapshotsPage } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { type SnapshotCollectionRoute, type SnapshotCollectionsRoute, type SnapshotFavoritesRoute, type SnapshotsRoute, StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The page of a route no Effect UI page renders (`NotFound`): the browser Router leaves their links to a full page
 * load (`STUDIO_CLIENT_ROUTES` of `app/ui/studio-client-routes.ts`). The server answers such a URL with its own route
 * where `createStudioRouter` has one (an admin, asset, data, file, form, page or platform route), and otherwise with
 * the Worker's 404, from the router's default handler or from `routeAnswer` of `app/http/effect-ui-pages.ts` when the
 * page router matches the URL only through `NotFound`, after any redirect; so this only marks the gap.
 */
const StudioAppNotFound = <Msg>(h: Html.H<Msg>) => {
  return h.main.attr('id', 'main');
};

/**
 * The props of the connection page at the key form's action: the server's rejection of the posted key, if any.
 */
const rejectionProps = (rejection: string | undefined) => {
  return Option.match(Option.fromUndefinedOr(rejection), {
    onNone: Function.constant({}),
    onSome: (message) => {
      return {
        initialRejection: message,
      };
    },
  });
};

/**
 * The view of the library page of a library route, keyed by its path, so a change of filter, cursor or open image
 * updates it in place; the page writes the image its address names itself.
 */
const libraryPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (library: LibraryRoute) => {
    return LibraryPage(h, {
      key: StudioRoute.printPath(library),
      props: {
        route: library,
      },
    });
  };
};

/**
 * The view of the group page of a group route, keyed by its path, so a change of open image updates it in place; the
 * page writes the image its address names itself, and its request to leave for the groups and its report that the
 * group could not be loaded come up as {@link StudioAppMessage}s.
 */
const groupPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (group: GroupRoute) => {
    return GroupPage(h, {
      key: StudioRoute.printPath(group),
      onEmit: {
        FailedLookup: ({ failure }) => {
          return StudioAppMessage.FailedLookupGroupPage({
            failure,
          });
        },
        RequestedGroups: () => {
          return StudioAppMessage.RequestedGroupsGroupPage();
        },
      },
      props: {
        route: group,
      },
    });
  };
};

/**
 * What keys the page a route shows: its path, but one key for the Snapshot Finder's search, its favorites, its
 * collections and one collection, which are one page in four modes, so switching between them keeps the page, and the
 * saves of what the person chose, that run in it: a snapshot added to a collection from the gallery is still being
 * saved when the person opens the collection, whose page then lists it once that save ends.
 */
export const pageKeyOf = (route: typeof StudioRoute.Type) => {
  if (Predicate.isTagged(route, 'SnapshotCollection') || Predicate.isTagged(route, 'SnapshotCollections') || Predicate.isTagged(route, 'SnapshotFavorites')) {
    return StudioRoute.printPath(StudioRoute.Snapshots());
  }

  return StudioRoute.printPath(route);
};

/**
 * The view of the Snapshot Finder's page, keyed as {@link pageKeyOf} keys it.
 */
const snapshotsPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (snapshots: SnapshotCollectionRoute | SnapshotCollectionsRoute | SnapshotFavoritesRoute | SnapshotsRoute) => {
    return SnapshotsPage(h, {
      key: pageKeyOf(snapshots),
      props: {
        route: snapshots,
      },
    });
  };
};

/**
 * The view of the groups page of a groups route, keyed by its path.
 */
const groupsPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (groups: GroupsRoute) => {
    return GroupsPage(h, {
      key: StudioRoute.printPath(groups),
      props: groupsPageProps(groups),
    });
  };
};

/**
 * The view of the result page of a result route, keyed by its path; its request to leave for the library and its
 * report that its result could not be loaded come up as {@link StudioAppMessage}s.
 */
const resultPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (result: ResultRoute) => {
    return ResultPage(h, {
      key: StudioRoute.printPath(result),
      onEmit: {
        FailedLookup: ({ failure }) => {
          return StudioAppMessage.FailedLookupResultPage({
            failure,
          });
        },
        RequestedLibrary: () => {
          return StudioAppMessage.RequestedLibraryResultPage();
        },
      },
      props: resultPageProps(result),
    });
  };
};

/**
 * Options of {@link StudioAppRouteContent}.
 */
interface StudioAppRouteContentOptions {
  /**
   * The route and the server's rejection.
   */
  readonly props: typeof StudioAppProps.Type;
}

/**
 * The page of a route: the library, group, result, groups and connection pages keyed by their path, so a new path
 * mounts a fresh page while a search change updates it in place, the connection page with the server's rejection at the
 * key form's action, and the empty main landmark for a route no page renders (`NotFound`).
 */
export const StudioAppRouteContent = (h: Html.H<typeof StudioAppMessage.Type>, options: StudioAppRouteContentOptions) => {
  const { rejection, route } = options.props;

  return StudioRoute.match(route, {
    Connection: (connection) => {
      return ConnectionPage(h, {
        key: StudioRoute.printPath(connection),
        props: connectionPageProps(connection),
      });
    },
    ConnectionAnswer: (answer) => {
      return ConnectionPage(h, {
        key: StudioRoute.printPath(answer),
        props: rejectionProps(rejection),
      });
    },
    Group: groupPageIn(h),
    Groups: groupsPageIn(h),
    Home: libraryPageIn(h),
    Library: libraryPageIn(h),
    NotFound: Function.constant(StudioAppNotFound(h)),
    Result: resultPageIn(h),
    SnapshotCollection: snapshotsPageIn(h),
    SnapshotCollections: snapshotsPageIn(h),
    SnapshotFavorites: snapshotsPageIn(h),
    Snapshots: snapshotsPageIn(h),
  });
};
