import { Struct } from 'effect';

import type { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * A route the library page renders: the root and `/library`, both with the library query in their search.
 */
export type LibraryRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Home' | 'Library';
  }
>;

/**
 * The route of a group's page, with the image its viewer shows in its search.
 */
export type GroupRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Group';
  }
>;

/**
 * The route of a result's page.
 */
export type ResultRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Result';
  }
>;

/**
 * The route of the Snapshot Finder's page.
 */
export type SnapshotsRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Snapshots';
  }
>;

/**
 * The route of the groups listing, with the start of the page it shows in its search.
 */
type GroupsRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Groups';
  }
>;

/**
 * The props of the groups page at the groups route: the start of the page of groups it shows.
 */
export const groupsPageProps = (groups: GroupsRoute) => {
  return {
    start: groups.search,
  };
};

/**
 * The props of the result page at a result route: the generation address of the result.
 */
export const resultPageProps = (result: ResultRoute) => {
  return {
    address: result.params,
  };
};

/**
 * The route of the connection page, with the confirmation it shows after a change without JavaScript in its search.
 */
type ConnectionRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Connection';
  }
>;

/**
 * The props of the connection page at its route: the confirmation its `notice` search parameter names, if any, as the
 * `initialNotice` that seeds the page.
 */
export const connectionPageProps = (connection: ConnectionRoute) => {
  return Struct.renameKeys(connection.search, {
    notice: 'initialNotice',
  });
};
