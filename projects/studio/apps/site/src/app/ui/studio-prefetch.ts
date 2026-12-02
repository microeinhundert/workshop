import { Router } from '@effect/ui';
import { Function } from 'effect';

import { STUDIO_CLIENT_ROUTES } from '#src/app/ui/studio-client-routes.ts';
import { connectionPageProps, groupsPageProps, resultPageProps } from '#src/app/ui/studio-page-props.ts';
import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites, ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { ConnectionPage } from '#src/pages/connect/connection-page/connection-page.ts';
import { GroupPage } from '#src/pages/groups/group-page/group-page.ts';
import { GroupsPage } from '#src/pages/groups/groups-page/groups-page.ts';
import { LibraryPage } from '#src/pages/library/library-page/library-page.ts';
import { ResultPage } from '#src/pages/results/result-page/result-page.ts';
import { SnapshotsPage } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';

/**
 * The query layers of every page `studioPrefetch` names, which `Router.prefetch` runs in the declaring root's context:
 * the root provides them, and the pages, which provide them too, read the same cache entries, keyed by query and args.
 */
export const STUDIO_PAGE_QUERIES = [
  ConnectionStatus.layer,
  GroupProgress.layer,
  GroupStatus.layer,
  ListFavorites.layer,
  ListGroups.layer,
  ListImages.layer,
  ResultInfo.layer,
  SearchSnapshots.layer,
  ListSnapshotCollectionMembers.layer,
  ListSnapshotCollections.layer,
  ListSnapshotFavorites.layer,
  ListSnapshotMemberships.layer,
  ListSnapshotRejections.layer,
  ReadSnapshotPreferences.layer,
];

/**
 * The prefetch of every route the browser Router takes over, with the props `StudioApp` gives its page: hovering,
 * focusing or touching a link to it, or pushing it, starts the page's queries before the page mounts. The key form's
 * answer has nothing to prefetch, since only a posted form reaches it.
 */
export const studioPrefetch = Router.prefetch(STUDIO_CLIENT_ROUTES, {
  Connection: (connection) => {
    return [Router.page(ConnectionPage, connectionPageProps(connection))];
  },
  ConnectionAnswer: Function.constant([]),
  Group: (group) => {
    return [
      Router.page(GroupPage, {
        route: group,
      }),
    ];
  },
  Groups: (groups) => {
    return [Router.page(GroupsPage, groupsPageProps(groups))];
  },
  Home: (library) => {
    return [
      Router.page(LibraryPage, {
        route: library,
      }),
    ];
  },
  Library: (library) => {
    return [
      Router.page(LibraryPage, {
        route: library,
      }),
    ];
  },
  Result: (result) => {
    return [Router.page(ResultPage, resultPageProps(result))];
  },
  SnapshotCollection: (snapshots) => {
    return [
      Router.page(SnapshotsPage, {
        route: snapshots,
      }),
    ];
  },
  SnapshotCollections: (snapshots) => {
    return [
      Router.page(SnapshotsPage, {
        route: snapshots,
      }),
    ];
  },
  SnapshotFavorites: (snapshots) => {
    return [
      Router.page(SnapshotsPage, {
        route: snapshots,
      }),
    ];
  },
  Snapshots: (snapshots) => {
    return [
      Router.page(SnapshotsPage, {
        route: snapshots,
      }),
    ];
  },
});
