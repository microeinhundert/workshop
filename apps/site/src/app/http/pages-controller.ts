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
import { type GalleryFilterSchema, galleryPosition, GalleryQuerySchema } from '#src/features/generations/model/gallery-views.ts';
import { Gallery } from '#src/features/generations/ui/gallery.tsx';
import { Group } from '#src/features/generations/ui/group.tsx';
import { Result } from '#src/features/results/ui/result.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import type { ActivePage } from '#src/shared/ui/studio-sidebar/studio-sidebar.tsx';

/**
 * The confirmation named by the connection page's `notice` query parameter, if it is a known one.
 */
const requestedNotice = (url: URL) => {
  return Option.flatMap(nonEmptySearchParam(url, 'notice'), connectionNotice);
};

/**
 * Decodes the gallery position and filter a gallery URL's query names.
 */
const galleryQuery = decodeQuery(GalleryQuerySchema, 'Invalid generations query');

/**
 * How a gallery page is rendered for its filter: its sidebar entry and title, and the hydration of its listing at a
 * position.
 */
interface GalleryListing {
  readonly active: ActivePage;
  readonly hydration: typeof PAGE_HYDRATION.gallery;
  readonly title: string;
}

/**
 * How a gallery page is rendered for its filter.
 */
const galleryListing = (filter: typeof GalleryFilterSchema.Type | undefined) => {
  return Match.value(filter).pipe(
    Match.when('favorites', (): GalleryListing => {
      return {
        active: 'favorites',
        hydration: PAGE_HYDRATION.favorites,
        title: 'Your favorites',
      };
    }),
    Match.orElse((): GalleryListing => {
      return {
        active: 'library',
        hydration: PAGE_HYDRATION.gallery,
        title: 'Your generations',
      };
    }),
  );
};

/**
 * The gallery page at the requested cursor, showing all generations or only the favorites, seeded with the page the
 * server loaded.
 */
const galleryPage = Effect.fnUntraced(function* (page: PageRequest) {
  const query = yield* galleryQuery(page.url);
  const listing = galleryListing(query.filter);
  const hydration = yield* listing.hydration(galleryPosition(query));

  const node = createElement(Gallery, {
    hydration,
    query,
  });

  return yield* renderDocument(page, {
    active: listing.active,
    node,
    title: listing.title,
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
    active: 'library',
    node,
    title: 'Generation group',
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
    title: 'Your composition',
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
      generations: userAction(options, pages.generations, galleryPage),
      group: userAction(options, pages.group, groupPage),
      home: userAction(options, pages.home, galleryPage),
      result: userAction(options, pages.result, resultPage),
    },
    middleware: [requireChatGptUser],
  });
};
