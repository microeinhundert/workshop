import { Effect, Function, Option } from 'effect';
import { createElement } from 'remix/component';
import { createController } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import type { RefParams } from '@/app/http/generation-route-params';
import { type PageRequest, renderDocument } from '@/app/http/page-render';
import { nonEmptySearchParam } from '@/app/http/search-params';
import { type FrontendOptions, userAction } from '@/app/http/user-action';
import { CompositionService } from '@/app/studio-service';
import { PAGE_HYDRATION } from '@/app/views/page-seeds';
import { connectionNotice } from '@/features/connections/model/connection-display';
import { Connection } from '@/features/connections/ui/connection';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { Result } from '@/features/results/ui/result';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { galleryPosition } from '@/shared/rpc/studio-queries';

/**
 * The confirmation named by the connection page's `notice` query parameter, if it is a known one.
 */
const requestedNotice = (url: URL) => {
  return Option.flatMap(nonEmptySearchParam(url, 'notice'), connectionNotice);
};

/**
 * The generation or group a page route addresses, as the RPCs address it; its view validates the ids.
 */
const addressOf = (params: RefParams) => {
  return { draft_id: params.draftId, request_id: params.requestId };
};

/**
 * The gallery page at the requested cursor, seeded with the page of generations the server loaded.
 */
const galleryPage = Effect.fnUntraced(function* (page: PageRequest) {
  const position = galleryPosition(nonEmptySearchParam(page.url, 'cursor'));
  const hydration = yield* PAGE_HYDRATION.gallery(position);
  const node = createElement(Gallery, { hydration, position });

  return yield* renderDocument(page, { active: 'library', node, title: 'Your generations' });
});

/**
 * The connection page with a notice; a failure status marks the notice as an error.
 */
export const connectionPage = Effect.fnUntraced(function* (page: PageRequest, message: string, failureStatus?: number) {
  const studio = yield* CompositionService;
  const state = yield* studio.status();
  const node = createElement(Connection, { notice: { connected: state.connected, failed: failureStatus !== undefined, message } });

  return yield* renderDocument(page, { active: 'connection', node, status: failureStatus ?? 200, title: 'Connection' });
});

/**
 * The page of the group addressed by the route, seeded with its saved state.
 */
const groupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const address = addressOf(params);
  const hydration = yield* PAGE_HYDRATION.group(address);
  const node = createElement(Group, { address, hydration });

  return yield* renderDocument(page, { active: 'library', node, title: 'Generation group' });
});

/**
 * The detail page of one finished generation, seeded with its details.
 */
const resultPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const address = addressOf(params);
  const hydration = yield* PAGE_HYDRATION.result(address);
  const node = createElement(Result, { address, hydration });

  return yield* renderDocument(page, { active: 'library', node, title: 'Your composition' });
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
