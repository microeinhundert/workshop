import { Effect, Option, Record, Result, Schema } from 'effect';
import { Url, UrlParams } from 'effect/http';
import { createElement } from 'remix/component';
import { createAction } from 'remix/router';

import { type FrontendOptions, type PageRequest, refFrom, type RefParams, renderDocument, runPage } from '@/app/http/page-runtime';
import { nonEmptySearchParam } from '@/app/http/script-assets';
import { present } from '@/app/mcp/tool-presenter';
import { CompositionService, type Studio } from '@/app/studio-service';
import type { StudioData } from '@/app/transport-data';
import { Connection } from '@/features/connections/ui/connection';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { ResultView } from '@/features/results/ui/result';
import { ValidationError } from '@/shared/model/domain-errors';
import type { GenerationRef } from '@/shared/model/identity';
import { GalleryPageSchema, GroupStateSchema } from '@/shared/model/view-models';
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
 * Presents group data and decodes it into the state the group component renders.
 */
const decodeGroupState = Effect.fnUntraced(function* (data: StudioData, origin: string) {
  const presented = yield* present(data, origin);

  return yield* Schema.decodeUnknownEffect(GroupStateSchema)(presented);
});

/**
 * The gallery of the user's generations, optionally with a failure message and status.
 */
export const galleryPage = Effect.fnUntraced(function* (page: PageRequest, message?: string, status?: number) {
  const studio = yield* CompositionService;
  const cursor = Option.getOrUndefined(nonEmptySearchParam(page.url, 'cursor'));
  const generations = yield* studio.listGenerations(cursor);
  const data = yield* present(generations, page.url.origin);

  const gallery = yield* Schema.decodeUnknownEffect(GalleryPageSchema)(data).pipe(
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
 * Renders a generation group from its transport data.
 */
const renderGroup = Effect.fnUntraced(function* (page: PageRequest, data: StudioData, message: string | undefined) {
  const state = yield* decodeGroupState(data, page.url.origin).pipe(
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
 * Actions rendering the Studio pages.
 */
export const pageActions = (options: FrontendOptions) => {
  return {
    connection: createAction(studioRoutes.connection, async ({ request }) => {
      return await runPage(options, request, (page) => {
        return connectionPage(page, Option.getOrUndefined(connectionNotice(page.url)));
      });
    }),
    generations: createAction(studioRoutes.generations, async ({ request }) => {
      return await runPage(options, request, galleryPage);
    }),
    group: createAction(studioRoutes.group, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return groupPage(page, params);
      });
    }),
    home: createAction(studioRoutes.home, async ({ request }) => {
      return await runPage(options, request, galleryPage);
    }),
    result: createAction(studioRoutes.result, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return resultPage(page, params);
      });
    }),
  };
};
