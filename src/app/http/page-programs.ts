import { Effect, Option } from 'effect';
import { createElement } from 'remix/component';
import { createController } from 'remix/router';

import { nonEmptySearchParam } from '@/app/http/browser-assets';
import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { type FrontendOptions, type PageRequest, refFrom, type RefParams, renderDocument, userAction } from '@/app/http/page-runtime';
import { presentGallery, presentGroup, presentResultInfo } from '@/app/mcp/tool-presenter';
import { CompositionService } from '@/app/studio-service';
import { connectionNotice } from '@/features/connections/model/connection-display';
import { Connection } from '@/features/connections/ui/connection';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { Result } from '@/features/results/ui/result';
import type { GenerationRef } from '@/shared/model/identity';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { dehydrateGenerations, dehydrateGroup, dehydrateResultInfo } from '@/shared/rpc/studio-client';

/**
 * The confirmation named by the connection page's `notice` query parameter, if it is a known one.
 */
const requestedNotice = (url: URL) => {
  return Option.flatMap(nonEmptySearchParam(url, 'notice'), connectionNotice);
};

/**
 * The generation or group a page route addresses, as the RPCs address it.
 */
const addressOf = (ref: GenerationRef) => {
  return { draft_id: ref.draftId, request_id: ref.requestId };
};

/**
 * The gallery page at the requested cursor, seeded with the page of generations the server loaded.
 */
const galleryPage = Effect.fnUntraced(function* (page: PageRequest) {
  const studio = yield* CompositionService;
  const requested = nonEmptySearchParam(page.url, 'cursor');
  const generations = yield* studio.listGenerations(Option.getOrUndefined(requested));

  const cursor = Option.getOrElse(requested, () => {
    return '';
  });

  const presented = yield* presentGallery(generations, page.url.origin);
  const node = createElement(Gallery, { cursor, hydration: dehydrateGenerations(cursor, presented) });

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
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;
  const group = yield* studio.bulkStatus(ref);
  const presented = yield* presentGroup(group, page.url.origin);
  const address = addressOf(ref);
  const node = createElement(Group, { address, hydration: dehydrateGroup(address, presented) });

  return yield* renderDocument(page, { active: 'library', node, title: 'Generation group' });
});

/**
 * The detail page of one finished generation, seeded with its details.
 */
const resultPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;
  const preview = yield* studio.preview(ref);
  const info = yield* presentResultInfo(preview);
  const address = addressOf(ref);
  const node = createElement(Result, { address, hydration: dehydrateResultInfo(address, info) });

  return yield* renderDocument(page, { active: 'library', node, title: 'Your composition' });
});

/**
 * The connection page with the confirmation named by its `notice` query parameter.
 */
const noticedConnectionPage = (page: PageRequest) => {
  return connectionPage(
    page,
    Option.getOrElse(requestedNotice(page.url), () => {
      return '';
    }),
  );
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
