import { Array, Cause, Effect, Number, Option, Predicate, Record, Result, Schema, String } from 'effect';
import { HttpServerRequest, HttpServerResponse, Url, UrlParams } from 'effect/http';
import { createElement, type RemixNode } from 'remix/component';
import { renderToStream } from 'remix/component/server';
import { createMatcher } from 'remix/route-pattern/match';
import { createAction, createController, createRouter } from 'remix/router';

import { defectResponse, reportDefect } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { type GuardedRequest, requireApiWrite, requireAuthenticatedUser, requireRequestUrl } from '@/app/http/request-guards';
import { errorResponse, privatePage } from '@/app/http/responses';
import { present } from '@/app/mcp/tool-presenter';
import { CompositionService, type Studio, type StudioLayer } from '@/app/studio-service';
import type { StudioData } from '@/app/transport-data';
import { Connection } from '@/features/connections/ui/connection';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { ResultView } from '@/features/results/ui/result';
import { randomUuid } from '@/shared/lib/random-id';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';
import { GenerationRef } from '@/shared/model/identity';
import { GalleryPageSchema, GroupStateSchema } from '@/shared/model/view-models';
import { StudioDocument } from '@/shared/ui/page-layout';
import { studioRoutes } from '@/shared/ui/routes';

export interface FrontendAssets {
  boot: string;
  chunks: Record<string, string>;
  script: string;
  styles: Record<'connection' | 'gallery' | 'group' | 'result' | 'shared', string>;
  version: string;
}

export interface FrontendOptions extends FrontendAssets {
  layerFor: (user: string) => StudioLayer;
}

type PageKind = Exclude<keyof FrontendAssets['styles'], 'shared'>;

type PageProgram = Effect.Effect<HttpServerResponse.HttpServerResponse, InboundFailure | StudioFailure, CompositionService>;

interface RefParams {
  draftId: string;
  requestId: string;
}

/**
 * The request a page program answers, together with the assets its document links to.
 * Remix renders from the native request; the guards read its Effect view and its parsed URL.
 */
interface PageRequest {
  assets: FrontendAssets;
  guarded: GuardedRequest;
  request: Request;
  url: URL;
}

/**
 * What a page renders inside the shared Studio document.
 */
interface PageView {
  kind: PageKind;
  node: RemixNode;
  status?: number;
  title: string;
}

/**
 * Confirmation messages the connection page shows after a redirect, keyed by the `notice` query parameter.
 */
const CONNECTION_NOTICES: Record.ReadonlyRecord<string, string> = {
  connected: 'You’re connected. Return to your ChatGPT conversation to continue.',
  removed: 'Saved key removed. You can reconnect at any time.',
};

/**
 * Matches a group page path, used to validate where a delete form asks to return to.
 */
const GROUP_MATCHER = createMatcher(studioRoutes.group.pattern);

/**
 * Cache policy of versioned scripts, whose URL changes whenever their content does.
 */
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

/**
 * Reads the submitted form, reporting an unreadable body as a validation error.
 * Native forms arrive URL-encoded or as multipart data, which the platform parser handles alike.
 */
const formBody = (request: Request) => {
  return Effect.tryPromise({
    catch: () => {
      return new ValidationError('Invalid Studio form');
    },
    try: async () => {
      return await request.formData();
    },
  });
};

/**
 * Validates the draft and request ids of a page route.
 */
const refFrom = (params: RefParams) => {
  return Effect.fromResult(GenerationRef.make(params.draftId, params.requestId));
};

/**
 * Requires a same-origin POST before a form action changes anything.
 */
const requireWrite = (page: PageRequest) => {
  return Effect.fromResult(requireApiWrite(page.guarded, page.url));
};

/**
 * A query parameter's first value, treating an empty value like an absent one.
 */
const nonEmptySearchParam = (url: URL, name: string) => {
  return Option.filter(UrlParams.getFirst(Url.urlParams(url), name), String.isNonEmpty);
};

/**
 * The URL of a native request, or nothing in the impossible case that the runtime handed over an invalid one.
 */
const requestUrl = (request: Request) => {
  return Result.getSuccess(Url.fromString(request.url));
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
 * The route label of a defect report: the first path segment, never the ids that follow it.
 */
const defectRoute = (request: Request) => {
  const section = Option.flatMap(requestUrl(request), (url) => {
    return Option.flatMap(Array.get(String.split(url.pathname, '/'), 1), presentText);
  });

  if (Option.isNone(section)) {
    return 'remix/home';
  }

  return `remix/${section.value}`;
};

/**
 * Redirects a completed form submission so a reload does not submit it again.
 */
const redirect = (location: string) => {
  return HttpServerResponse.redirect(location, { headers: { 'cache-control': 'private, no-store' }, status: 303 });
};

/**
 * The plain-text 404 for unknown or outdated script requests.
 */
const notFound = () => {
  return HttpServerResponse.raw('Not found', { headers: { 'cache-control': 'no-store' }, status: 404 });
};

/**
 * Serves a browser script; only versioned requests may be cached, and then forever.
 */
const scriptResponse = (body: string, isImmutable: boolean) => {
  return HttpServerResponse.raw(body, {
    headers: {
      'cache-control': isImmutable ? IMMUTABLE_CACHE : 'no-store',
      'content-type': 'text/javascript;charset=utf-8',
      'x-content-type-options': 'nosniff',
    },
  });
};

/**
 * Serves a top-level script, refusing a version other than the deployed one so stale pages fail loudly.
 */
const serveScript = (assets: FrontendAssets, request: Request, body: string) => {
  const version = Option.flatMap(requestUrl(request), (url) => {
    return nonEmptySearchParam(url, 'v');
  });

  if (Option.isSome(version) && version.value !== assets.version) {
    return notFound();
  }

  return scriptResponse(body, Option.isSome(version));
};

/**
 * Serves a code-split chunk of the browser bundle by name.
 */
const serveChunk = (assets: FrontendAssets, name: string) => {
  const chunk = Record.get(assets.chunks, `${name}.js`);

  if (Option.isNone(chunk)) {
    return notFound();
  }

  return scriptResponse(chunk.value, true);
};

/**
 * The export a client entry id names after its `#`, or an empty name when it has none.
 */
const clientExportName = (entryId: string) => {
  return Option.getOrElse(Array.get(String.split(entryId, '#'), 1), () => {
    return '';
  });
};

/**
 * Streams a page inside the Studio document; hydrated components load from the versioned Studio script.
 */
const renderDocument = Effect.fnUntraced(function* (page: PageRequest, view: PageView) {
  const { assets, request } = page;
  const nonce = yield* randomUuid;

  const html = createElement(
    StudioDocument,
    {
      active: view.kind === 'connection' ? 'connection' : 'library',
      assetHref: `${studioRoutes.boot.href()}?v=${assets.version}`,
      nonce,
      styles: `${assets.styles.shared}\n${assets.styles[view.kind]}`,
      title: view.title,
    },
    view.node,
  );

  const body = renderToStream(html, {
    frameSrc: request.url,
    nonce,
    onError: (error) => {
      Effect.runSync(reportDefect(Cause.die(error), request, 'remix/render'));
    },
    resolveClientEntry: (entryId) => {
      return { exportName: clientExportName(entryId), href: `${studioRoutes.script.href()}?v=${assets.version}` };
    },
    signal: request.signal,
  });

  return privatePage(body, { nonce, status: view.status ?? 200 });
});

/**
 * Runs a page program for the signed-in user and turns its typed failures into error responses.
 */
const authorizedPage = Effect.fnUntraced(function* (options: FrontendOptions, request: Request, build: (page: PageRequest) => PageProgram) {
  const outcome = yield* Effect.result(
    Effect.gen(function* () {
      const guarded = HttpServerRequest.fromWeb(request);
      const url = yield* Effect.fromResult(requireRequestUrl(request.url));
      const user = yield* Effect.fromResult(requireAuthenticatedUser(guarded));

      return yield* build({ assets: options, guarded, request, url }).pipe(Effect.provide(options.layerFor(user)));
    }),
  );

  if (Result.isFailure(outcome)) {
    return errorResponse(outcome.failure);
  }

  return outcome.success;
});

/**
 * Runs a page program at the Remix boundary; defects become an opaque, logged 500.
 */
const runPage = async (options: FrontendOptions, request: Request, build: (page: PageRequest) => PageProgram) => {
  const page = authorizedPage(options, request, build).pipe(
    Effect.catchCause((cause) => {
      return defectResponse(cause, request, defectRoute(request));
    }),
  );

  return HttpServerResponse.toWeb(await Effect.runPromise(page, { signal: request.signal }));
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
 * Whether a generation belongs to a saved group; an unreadable group counts as not containing it.
 */
const isGroupMember = Effect.fnUntraced(function* (studio: Studio, group: GenerationRef, member: GenerationRef) {
  const saved = yield* Effect.result(studio.bulkStatus(group));

  if (Result.isFailure(saved) || group.draftId !== member.draftId) {
    return false;
  }

  return Array.some(saved.success.items, (item) => {
    return item.request_id === member.requestId;
  });
});

/**
 * Returns to the owning group page after deleting one of its members, when the form asked for it.
 * Only a group that really contains the member is accepted, so the form cannot redirect elsewhere.
 */
const groupReturnTarget = Effect.fnUntraced(function* (request: Request, studio: Studio, ref: GenerationRef, returnTo: FormDataEntryValue | null) {
  if (!Predicate.isString(returnTo) || !String.startsWith('/batches/')(returnTo)) {
    return Option.none<string>();
  }

  const candidate = Option.fromNullishOr(GROUP_MATCHER.match(returnTo, { baseURL: request.url }));

  if (Option.isNone(candidate)) {
    return Option.none<string>();
  }

  const { params } = candidate.value;
  const group = yield* refFrom(params);

  if (!(yield* isGroupMember(studio, group, ref))) {
    return Option.none<string>();
  }

  return Option.some(studioRoutes.group.href(params));
});

/**
 * The gallery of the user's generations, optionally with a failure message and status.
 */
const galleryPage = Effect.fnUntraced(function* (page: PageRequest, message?: string, status?: number) {
  const studio = yield* CompositionService;
  const cursor = Option.getOrUndefined(nonEmptySearchParam(page.url, 'cursor'));
  const data = yield* present(yield* studio.listGenerations(cursor), page.url.origin);

  const gallery = yield* Schema.decodeUnknownEffect(GalleryPageSchema)(data).pipe(
    Effect.mapError(() => {
      return new ValidationError('Saved gallery data is invalid');
    }),
  );

  // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
  const node = createElement(Gallery, { message, page: gallery, requestCursor: cursor });

  return yield* renderDocument(page, { kind: 'gallery', node, status: status ?? 200, title: 'Your generations' });
});

/**
 * The connection page; a failure status marks the message as an error.
 */
const connectionPage = Effect.fnUntraced(function* (page: PageRequest, message: string | undefined, failureStatus?: number) {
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
      return new ValidationError('Saved group data is invalid');
    }),
  );

  // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
  const node = createElement(Group, { message, state });

  return yield* renderDocument(page, { kind: 'group', node, title: 'Generation group' });
});

/**
 * Refreshes and renders a group; when refreshing fails, the saved state is shown with the failure message.
 */
const refreshedGroupPage = Effect.fnUntraced(function* (page: PageRequest, ref: GenerationRef, pollCursor?: number) {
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
  return yield* refreshedGroupPage(page, yield* refFrom(params));
});

/**
 * The member cursor submitted by the group page's refresh form.
 * A missing or blank field starts from the first member; anything that is not a number stays NaN, which the poll rejects.
 */
const pollCursorFrom = (value: FormDataEntryValue | null) => {
  if (value === null) {
    return 0;
  }

  if (!Predicate.isString(value)) {
    return globalThis.Number.NaN;
  }

  if (String.isEmpty(String.trim(value))) {
    return 0;
  }

  return Option.getOrElse(Number.parse(value), () => {
    return globalThis.Number.NaN;
  });
};

/**
 * Handles the group page's refresh form, polling from the submitted member cursor.
 */
const pollGroupPage = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  yield* requireWrite(page);
  const body = yield* formBody(page.request);
  const pollCursor = pollCursorFrom(body.get('poll_cursor'));

  return yield* refreshedGroupPage(page, yield* refFrom(params), pollCursor);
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
 * Saves a submitted BFL API key; a rejected key re-renders the connection page with the reason.
 */
const connectKey = Effect.fnUntraced(function* (page: PageRequest) {
  yield* requireWrite(page);
  const body = yield* formBody(page.request);
  const studio = yield* CompositionService;
  const key = body.get('key');

  if (!Predicate.isString(key)) {
    return yield* connectionPage(page, 'Enter a valid BFL API key.', 400);
  }

  const outcome = yield* Effect.result(studio.connect(key));

  if (Result.isFailure(outcome)) {
    return yield* connectionPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(`${studioRoutes.connection.href()}?notice=connected`);
});

/**
 * Removes the saved BFL API key and confirms it on the connection page.
 */
const disconnectKey = Effect.fnUntraced(function* (page: PageRequest) {
  yield* requireWrite(page);
  const studio = yield* CompositionService;
  yield* studio.disconnect();

  return redirect(`${studioRoutes.connection.href()}?notice=removed`);
});

/**
 * Runs a deletion and redirects to the return target or the gallery; a failure re-renders the gallery with the reason.
 */
const deleteAndRedirect = Effect.fnUntraced(function* <Deleted>(page: PageRequest, deletion: Effect.Effect<Deleted, StudioFailure>, returnTarget: Option.Option<string>) {
  const outcome = yield* Effect.result(deletion);

  if (Result.isFailure(outcome)) {
    return yield* galleryPage(page, outcome.failure.message, errorResponse(outcome.failure).status);
  }

  return redirect(
    Option.getOrElse(returnTarget, () => {
      return studioRoutes.generations.href();
    }),
  );
});

/**
 * Deletes one generation, returning to its group page when the form came from there.
 */
const deleteGeneration = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  yield* requireWrite(page);
  const ref = yield* refFrom(params);
  const body = yield* formBody(page.request);
  const studio = yield* CompositionService;
  const returnTarget = yield* groupReturnTarget(page.request, studio, ref, body.get('returnTo'));

  return yield* deleteAndRedirect(page, studio.deleteGeneration(ref), returnTarget);
});

/**
 * Deletes a whole generation group and returns to the gallery.
 */
const deleteGroup = Effect.fnUntraced(function* (page: PageRequest, params: RefParams) {
  yield* requireWrite(page);
  const ref = yield* refFrom(params);
  // The form carries no fields, but an unreadable body is still rejected like on every other form action.
  yield* formBody(page.request);
  const studio = yield* CompositionService;

  return yield* deleteAndRedirect(page, studio.deleteBulk(ref), Option.none());
});

/**
 * Actions serving the browser scripts, which need no signed-in user.
 */
const scriptActions = (options: FrontendOptions) => {
  return {
    boot: createAction(studioRoutes.boot, ({ request }) => {
      return HttpServerResponse.toWeb(serveScript(options, request, options.boot));
    }),
    chunk: createAction(studioRoutes.chunk, ({ params }) => {
      return HttpServerResponse.toWeb(serveChunk(options, params.name));
    }),
    script: createAction(studioRoutes.script, ({ request }) => {
      return HttpServerResponse.toWeb(serveScript(options, request, options.script));
    }),
  };
};

/**
 * Actions rendering the Studio pages.
 */
const pageActions = (options: FrontendOptions) => {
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

/**
 * Actions handling the Studio's native form submissions.
 */
const formActions = (options: FrontendOptions) => {
  return {
    connect: createAction(studioRoutes.connect, async ({ request }) => {
      return await runPage(options, request, connectKey);
    }),
    deleteGeneration: createAction(studioRoutes.deleteGeneration, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return deleteGeneration(page, params);
      });
    }),
    deleteGroup: createAction(studioRoutes.deleteGroup, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return deleteGroup(page, params);
      });
    }),
    disconnect: createAction(studioRoutes.disconnect, async ({ request }) => {
      return await runPage(options, request, disconnectKey);
    }),
    pollGroup: createAction(studioRoutes.pollGroup, async ({ params, request }) => {
      return await runPage(options, request, (page) => {
        return pollGroupPage(page, params);
      });
    }),
  };
};

/**
 * Page controllers are the Remix boundary. They resolve data directly from the Effect use cases.
 */
export const createStudioFrontend = (options: FrontendOptions) => {
  const router = createRouter();
  router.map(
    studioRoutes,
    createController(studioRoutes, {
      actions: { ...scriptActions(options), ...pageActions(options), ...formActions(options) },
    }),
  );

  return async (request: Request) => {
    return await router.fetch(request);
  };
};
