import { Effect, Option, Record, Result, Schema } from 'effect';
import { Url, UrlParams } from 'effect/http';
import { createElement } from 'remix/component';
import { createController } from 'remix/router';

import { requireChatGptUser } from '@/app/http/chatgpt-identity';
import { type FrontendOptions, type PageRequest, refFrom, type RefParams, renderDocument, userAction } from '@/app/http/page-runtime';
import { nonEmptySearchParam } from '@/app/http/script-assets';
import { presentGallery, presentGroup } from '@/app/mcp/tool-presenter';
import { CompositionService, type Studio } from '@/app/studio-service';
import { Connection } from '@/features/connections/ui/connection';
import { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { GroupStateSchema } from '@/features/generations/model/group-views';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { ResultView } from '@/features/results/ui/result';
import { ValidationError } from '@/shared/model/domain-errors';
import type { GenerationRef } from '@/shared/model/identity';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * Confirmation messages the connection page shows after a redirect, keyed by the `notice` query parameter.
 */
const CONNECTION_NOTICES: Record.ReadonlyRecord<string, string> = {
  connected: 'You’re connected. Return to your ChatGPT conversation to continue.',
  removed: 'Saved key removed. You can reconnect at any time.',
};

/**
 * The confirmation message named by the page's `notice` query parameter, if it is a known one.
 */
const connectionNotice = (url: URL) => {
  return Option.flatMap(UrlParams.getFirst(Url.urlParams(url), 'notice'), (notice) => {
    return Record.get(CONNECTION_NOTICES, notice);
  });
};

/**
 * The latest group state: a full status read, or an incremental poll from the given member cursor.
 */
const refreshGroup = (studio: Studio, ref: GenerationRef, pollCursor: number | undefined) => {
  if (pollCursor === undefined) {
    return studio.bulkStatus(ref);
  }

  return studio.pollBulk(ref, pollCursor);
};

/**
 * Presents a group and encodes it into the state the group component renders.
 */
const encodeGroupState = Effect.fnUntraced(function* (group: Effect.Success<ReturnType<Studio['bulkStatus']>>, origin: string) {
  const presented = yield* presentGroup(group, origin);

  return yield* Schema.encodeEffect(GroupStateSchema)(presented);
});

/**
 * The gallery of the user's generations, optionally with a failure message and status.
 */
export const galleryPage = Effect.fnUntraced(function* (page: PageRequest, message?: string, status?: number) {
  const studio = yield* CompositionService;
  const cursor = Option.getOrUndefined(nonEmptySearchParam(page.url, 'cursor'));
  const generations = yield* studio.listGenerations(cursor);
  const presented = yield* presentGallery(generations, page.url.origin);

  const gallery = yield* Schema.encodeEffect(GalleryPageSchema)(presented).pipe(
    Effect.mapError(() => {
      return ValidationError.make({ message: 'Saved gallery data is invalid' });
    }),
  );

  // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
  const node = createElement(Gallery, { message, page: gallery, requestCursor: cursor });

  return yield* renderDocument(page, { kind: 'gallery', node, status: status ?? 200, title: 'Your generations' });
});

/**
 * The connection page; a failure status marks the message as an error.
 */
export const connectionPage = Effect.fnUntraced(function* (page: PageRequest, message: string | undefined, failureStatus?: number) {
  const studio = yield* CompositionService;
  const state = yield* studio.status();
  // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
  const node = createElement(Connection, { connected: state.connected, error: failureStatus !== undefined, message });

  return yield* renderDocument(page, { kind: 'connection', node, status: failureStatus ?? 200, title: 'Connection' });
});

/**
 * Renders a generation group from its saved state.
 */
const renderGroup = Effect.fnUntraced(function* (page: PageRequest, group: Effect.Success<ReturnType<Studio['bulkStatus']>>, message: string | undefined) {
  const state = yield* encodeGroupState(group, page.url.origin).pipe(
    Effect.mapError(() => {
      return ValidationError.make({ message: 'Saved group data is invalid' });
    }),
  );

  // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
  const node = createElement(Group, { message, state });

  return yield* renderDocument(page, { kind: 'group', node, title: 'Generation group' });
});

/**
 * Refreshes and renders a group; when refreshing fails, the saved state is shown with the failure message.
 */
export const refreshedGroupPage = Effect.fnUntraced(function* (page: PageRequest, ref: GenerationRef, pollCursor?: number) {
  const studio = yield* CompositionService;
  const outcome = yield* Effect.result(refreshGroup(studio, ref, pollCursor));

  if (Result.isFailure(outcome)) {
    const saved = yield* studio.bulkStatus(ref);

    return yield* renderGroup(page, saved, outcome.failure.message);
  }

  return yield* renderGroup(page, outcome.success, undefined);
});

/**
 * The page of the group addressed by the route.
 */
const groupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);

  return yield* refreshedGroupPage(page, ref);
});

/**
 * The detail page of one finished generation.
 */
const resultPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  const ref = yield* refFrom(params);
  const studio = yield* CompositionService;
  const preview = yield* studio.preview(ref);

  const node = createElement(ResultView, {
    draftId: ref.draftId,
    mime: preview.result.mime,
    prompt: preview.prompt_details,
    requestId: ref.requestId,
    sizeBytes: preview.result.size_bytes,
    ...preview.image_dimensions,
  });

  return yield* renderDocument(page, { kind: 'result', node, title: 'Your composition' });
});

/**
 * The connection page with the confirmation named by its `notice` query parameter.
 */
const noticedConnectionPage = (page: PageRequest) => {
  return connectionPage(page, Option.getOrUndefined(connectionNotice(page.url)));
};

/**
 * The gallery page without a failure message.
 */
const libraryPage = (page: PageRequest) => {
  return galleryPage(page);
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
      home: userAction(options, pages.home, libraryPage),
      result: userAction(options, pages.result, resultPage),
    },
    middleware: [requireChatGptUser],
  });
};
