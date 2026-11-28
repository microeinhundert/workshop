import { Effect, Function, Match, Option } from 'effect';
import { createElement } from 'remix/component';
import { createController } from 'remix/router';

import { requireChatGptUser } from '#src/app/http/chatgpt-identity.ts';
import { renderEffectUiPage, rendersWithEffectUi } from '#src/app/http/effect-ui-pages.ts';
import { refFrom, type RefParams } from '#src/app/http/generation-route-params.ts';
import { type PageRequest, renderDocument } from '#src/app/http/page-render.ts';
import { decodeQuery, nonEmptySearchParam } from '#src/app/http/search-params.ts';
import { type FrontendOptions, userAction } from '#src/app/http/user-action.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';
import { PAGE_HYDRATION } from '#src/app/views/page-hydration.ts';
import { connectionNotice } from '#src/features/connections/model/connection-view.ts';
import { Connection } from '#src/features/connections/ui/connection/connection.remix.tsx';
import { libraryLabel } from '#src/features/generations/model/library-display.ts';
import { type LibraryFilter, LibraryQuerySchema, libraryStart } from '#src/features/generations/model/library-query.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { Groups } from '#src/features/generations/ui/groups/groups.tsx';
import { Group } from '#src/features/results/ui/group/group.tsx';
import { Library } from '#src/features/results/ui/library/library.tsx';
import { Result } from '#src/features/results/ui/result.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The confirmation named by the connection page's `notice` query parameter, if it is a known one.
 */
const requestedNotice = (url: URL) => {
  return Option.flatMap(nonEmptySearchParam(url, 'notice'), connectionNotice);
};

/**
 * Decodes where the page a library URL's query names starts, and its filter.
 */
const libraryQuery = decodeQuery(LibraryQuerySchema, 'Invalid library query');

/**
 * Decodes where the page a groups URL's query names starts.
 */
const groupsQuery = decodeQuery(ListingStartSchema, 'Invalid groups query');

/**
 * The hydration of the listing a library page shows for its filter: the favorites, or every image.
 */
const libraryHydration = (filter: LibraryFilter) => {
  return Match.value(filter).pipe(Match.when('favorites', Function.constant(PAGE_HYDRATION.favorites)), Match.orElse(Function.constant(PAGE_HYDRATION.images)));
};

/**
 * The library page at the requested cursor, showing every image or only the favorites, seeded with the page the
 * server loaded; with the library page switched to Effect UI, its Effect UI page, which checks the query the same way.
 */
const libraryPage = Effect.fnUntraced(function* (page: PageRequest) {
  if (yield* rendersWithEffectUi('library')) {
    return yield* renderEffectUiPage(page);
  }

  const query = yield* libraryQuery(page.url);
  const hydration = yield* libraryHydration(query.filter)(libraryStart(query));

  const node = createElement(Library, {
    hydration,
    query,
  });

  return yield* renderDocument(page, {
    active: 'library',
    node,
    title: libraryLabel(query.filter),
  });
});

/**
 * The groups page at the requested cursor, seeded with the page the server loaded; with the groups page switched
 * to Effect UI, its Effect UI page, which checks the query the same way.
 */
const groupsPage = Effect.fnUntraced(function* (page: PageRequest) {
  if (yield* rendersWithEffectUi('groups')) {
    return yield* renderEffectUiPage(page);
  }

  const start = yield* groupsQuery(page.url);

  const hydration = yield* PAGE_HYDRATION.groups(start);

  const node = createElement(Groups, {
    hydration,
    start,
  });

  return yield* renderDocument(page, {
    active: 'groups',
    node,
    title: 'Groups',
  });
});

/**
 * The connection page with a notice; a failure status marks the notice as an error. With the connection page switched
 * to Effect UI, a failure renders its Effect UI page at the form's action with the failure as its rejection, and a
 * notice its Effect UI page at the requested URL, whose `notice` search parameter names it.
 */
export const connectionPage = Effect.fnUntraced(function* (page: PageRequest, message: string, failureStatus?: number) {
  if (yield* rendersWithEffectUi('connection')) {
    return yield* renderEffectUiPage(
      page,
      Option.map(Option.fromUndefinedOr(failureStatus), (status) => {
        return {
          message,
          status,
        };
      }),
    );
  }

  const studio = yield* StudioService;
  const state = yield* studio.status();

  const node = createElement(Connection, {
    notice: {
      connected: state.connected,
      failed: failureStatus !== undefined,
      message,
    },
  });

  return yield* renderDocument(page, {
    active: 'connection',
    node,
    status: failureStatus ?? 200,
    title: 'Connection',
  });
});

/**
 * The page of the group addressed by the route, seeded with its saved state; with the group page switched to Effect
 * UI, its Effect UI page, which decodes the address the same way.
 */
const groupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  if (yield* rendersWithEffectUi('group')) {
    return yield* renderEffectUiPage(page);
  }

  const address = yield* refFrom(params);
  const hydration = yield* PAGE_HYDRATION.group(address);

  const node = createElement(Group, {
    address,
    hydration,
  });

  return yield* renderDocument(page, {
    active: 'groups',
    node,
    title: 'Group',
  });
});

/**
 * The detail page of one finished generation, seeded with its details; with the result page switched to Effect UI,
 * its Effect UI page, which decodes the address the same way.
 */
const resultPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  if (yield* rendersWithEffectUi('result')) {
    return yield* renderEffectUiPage(page);
  }

  const address = yield* refFrom(params);
  const hydration = yield* PAGE_HYDRATION.result(address);

  const node = createElement(Result, {
    address,
    hydration,
  });

  return yield* renderDocument(page, {
    active: 'library',
    node,
    title: 'Image',
  });
});

/**
 * The connection page with the confirmation named by its `notice` query parameter.
 */
const noticedConnectionPage = (page: PageRequest) => {
  return connectionPage(page, Option.getOrElse(requestedNotice(page.url), Function.constant('')));
};

/**
 * The controller of the Studio pages, which only signed-in users may open.
 */
export const pagesController = (options: FrontendOptions) => {
  const { pages } = studioRoutes;

  return createController(pages, {
    actions: {
      connection: userAction(options, pages.connection, noticedConnectionPage),
      group: userAction(options, pages.group, groupPage),
      groups: userAction(options, pages.groups, groupsPage),
      home: userAction(options, pages.home, libraryPage),
      library: userAction(options, pages.library, libraryPage),
      result: userAction(options, pages.result, resultPage),
    },
    middleware: [requireChatGptUser],
  });
};
