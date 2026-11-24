import { Effect, Function, Match, Option } from 'effect';
import { createElement } from 'remix/component';
import { createController } from 'remix/router';

import { requireChatGptUser } from '#src/app/http/chatgpt-identity.ts';
import { refFrom, type RefParams } from '#src/app/http/generation-route-params.ts';
import { type PageRequest, renderDocument } from '#src/app/http/page-render.ts';
import { decodeQuery, nonEmptySearchParam } from '#src/app/http/search-params.ts';
import { type FrontendOptions, userAction } from '#src/app/http/user-action.ts';
import { StudioService } from '#src/app/lib/studio-service.ts';
import { PAGE_HYDRATION } from '#src/app/views/page-hydration.ts';
import { connectionNotice } from '#src/features/connections/model/connection-view.ts';
import { Connection } from '#src/features/connections/ui/connection/connection.tsx';
import { type GalleryFilterSchema, galleryPosition, GalleryPositionSchema, GalleryQuerySchema } from '#src/features/generations/model/gallery-views.ts';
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
 * Decodes the gallery position and filter a library URL's query names.
 */
const galleryQuery = decodeQuery(GalleryQuerySchema, 'Invalid generations query');

/**
 * Decodes the position a groups URL's query names.
 */
const groupsQuery = decodeQuery(GalleryPositionSchema, 'Invalid groups query');

/**
 * How a library page is rendered for its filter: its title, and the hydration of its listing at a position.
 */
interface GalleryListing {
  readonly hydration: typeof PAGE_HYDRATION.images;
  readonly title: string;
}

/**
 * How a library page is rendered for its filter.
 */
const galleryListing = (filter: typeof GalleryFilterSchema.Type | undefined) => {
  return Match.value(filter).pipe(
    Match.when('favorites', (): GalleryListing => {
      return {
        hydration: PAGE_HYDRATION.favorites,
        title: 'Favorites',
      };
    }),
    Match.orElse((): GalleryListing => {
      return {
        hydration: PAGE_HYDRATION.images,
        title: 'Library',
      };
    }),
  );
};

/**
 * The library page at the requested cursor, showing every image or only the favorites, seeded with the page the
 * server loaded.
 */
const libraryPage = Effect.fnUntraced(function* (page: PageRequest) {
  const query = yield* galleryQuery(page.url);
  const listing = galleryListing(query.filter);
  const hydration = yield* listing.hydration(galleryPosition(query));

  const node = createElement(Library, {
    hydration,
    query,
  });

  return yield* renderDocument(page, {
    active: 'library',
    node,
    title: listing.title,
  });
});

/**
 * The groups page at the requested cursor, seeded with the page the server loaded.
 */
const groupsPage = Effect.fnUntraced(function* (page: PageRequest) {
  const position = yield* groupsQuery(page.url);
  const hydration = yield* PAGE_HYDRATION.groups(position);

  const node = createElement(Groups, {
    hydration,
    position,
  });

  return yield* renderDocument(page, {
    active: 'groups',
    node,
    title: 'Groups',
  });
});

/**
 * The connection page with a notice; a failure status marks the notice as an error.
 */
export const connectionPage = Effect.fnUntraced(function* (page: PageRequest, message: string, failureStatus?: number) {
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
 * The page of the group addressed by the route, seeded with its saved state.
 */
const groupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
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
 * The detail page of one finished generation, seeded with its details.
 */
const resultPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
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
      generations: userAction(options, pages.generations, libraryPage),
      group: userAction(options, pages.group, groupPage),
      groups: userAction(options, pages.groups, groupsPage),
      home: userAction(options, pages.home, libraryPage),
      result: userAction(options, pages.result, resultPage),
    },
    middleware: [requireChatGptUser],
  });
};
