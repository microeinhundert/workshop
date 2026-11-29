import { Struct } from 'effect';

import type { StudioRoute } from '#src/routes/studio-route.ts';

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
 * The route of the groups listing, with the start of the page it shows in its search.
 */
type GroupsRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Groups';
  }
>;

/**
 * The props of the library page at a library route: the image its viewer shows and the library query.
 */
export const libraryPageProps = (library: LibraryRoute) => {
  return {
    ...Struct.pick(library.search, ['image']),
    query: Struct.omit(library.search, ['image']),
  };
};

/**
 * The props of the group page at a group route: the image its viewer shows and the generation address of the group.
 */
export const groupPageProps = (group: GroupRoute) => {
  return {
    ...group.search,
    address: group.params,
  };
};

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
