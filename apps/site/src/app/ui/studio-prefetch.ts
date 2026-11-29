import { Router } from '@effect/ui';
import { Function } from 'effect';

import { STUDIO_CLIENT_ROUTES } from '#src/app/ui/studio-client-routes.ts';
import { groupPageProps, groupsPageProps, libraryPageProps, resultPageProps } from '#src/app/ui/studio-page-props.ts';
import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { ConnectionPage } from '#src/features/connections/pages/connection-page/connection-page.ts';
import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { ListFavorites, ListGroups, ListImages } from '#src/features/generations/client/listing-queries.ts';
import { GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { GroupsPage } from '#src/features/generations/pages/groups-page/groups-page.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import { GroupPage } from '#src/features/results/pages/group-page/group-page.ts';
import { LibraryPage } from '#src/features/results/pages/library-page/library-page.ts';
import { ResultPage } from '#src/features/results/pages/result-page/result-page.ts';

/**
 * The query layers of every page `studioPrefetch` names, which `Router.prefetch` runs in the declaring root's context:
 * the root provides them, and the pages, which provide them too, read the same cache entries, keyed by query and args.
 */
export const STUDIO_PAGE_QUERIES = [ConnectionStatus.layer, GroupProgress.layer, GroupStatus.layer, ListFavorites.layer, ListGroups.layer, ListImages.layer, ResultInfo.layer];

/**
 * The prefetch of every route the browser Router takes over, with the props `StudioApp` gives its page: hovering,
 * focusing or touching a link to it, or pushing it, starts the page's queries before the page mounts. The key form's
 * answer has nothing to prefetch, since only a posted form reaches it.
 */
export const studioPrefetch = Router.prefetch(STUDIO_CLIENT_ROUTES, {
  Connection: (connection) => {
    return [Router.page(ConnectionPage, connection.search)];
  },
  ConnectionAnswer: Function.constant([]),
  Group: (group) => {
    return [Router.page(GroupPage, groupPageProps(group))];
  },
  Groups: (groups) => {
    return [Router.page(GroupsPage, groupsPageProps(groups))];
  },
  Home: (library) => {
    return [Router.page(LibraryPage, libraryPageProps(library))];
  },
  Library: (library) => {
    return [Router.page(LibraryPage, libraryPageProps(library))];
  },
  Result: (result) => {
    return [Router.page(ResultPage, resultPageProps(result))];
  },
});
