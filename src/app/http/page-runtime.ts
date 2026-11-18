import { Array, Cause, Effect, Option, Result, String } from 'effect';
import { HttpServerRequest, HttpServerResponse } from 'effect/http';
import { createElement, type RemixNode } from 'remix/component';
import { renderToStream } from 'remix/component/server';

import { defectResponse, reportDefect } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { type GuardedRequest, requireApiWrite, requireAuthenticatedUser, requireRequestUrl } from '@/app/http/request-guards';
import { errorResponse, privatePage } from '@/app/http/responses';
import { clientExportName, type FrontendAssets, requestUrl } from '@/app/http/script-assets';
import { asUser, type RequestServices, type StudioRequirements } from '@/app/studio-service';
import { randomUuid } from '@/shared/lib/random-id';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import type { StudioFailure } from '@/shared/model/errors';
import { requireGenerationRef } from '@/shared/model/identity';
import { StudioDocument } from '@/shared/ui/page-layout';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * Runs a finished page program on the application runtime, with the current request's bindings, until the
 * request's signal aborts it.
 */
export type PageRunner = (program: Effect.Effect<Response, never, RequestServices>, signal: AbortSignal) => Promise<Response>;

/**
 * The browser bundle together with the runner the pages of one request run on.
 */
export interface FrontendOptions extends FrontendAssets {
  readonly run: PageRunner;
}

/**
 * The page kinds that have their own stylesheet.
 */
type PageKind = Exclude<keyof FrontendAssets['styles'], 'shared'>;

/**
 * A page or form program: answers one request using the signed-in user's Studio.
 */
export type PageProgram = Effect.Effect<HttpServerResponse.HttpServerResponse, InboundFailure | StudioFailure, StudioRequirements>;

/**
 * The draft and request ids of a generation route.
 */
export interface RefParams {
  readonly draftId: string;
  readonly requestId: string;
}

/**
 * The request a page program answers, together with the assets its document links to.
 * Remix renders from the native request; the guards read its Effect view and its parsed URL.
 */
export interface PageRequest {
  readonly assets: FrontendAssets;
  readonly guarded: GuardedRequest;
  readonly request: Request;
  readonly url: URL;
}

/**
 * What a page renders inside the shared Studio document.
 */
interface PageView {
  readonly kind: PageKind;
  readonly node: RemixNode;
  readonly status?: number;
  readonly title: string;
}

/**
 * Reads the submitted form, reporting an unreadable body as a validation error.
 * Native forms arrive URL-encoded or as multipart data, which the platform parser handles alike.
 */
export const formBody = (request: Request) => {
  return Effect.tryPromise({
    catch: () => {
      return ValidationError.make({ message: 'Invalid Studio form' });
    },
    try: () => {
      return request.formData();
    },
  });
};

/**
 * Validates the draft and request ids of a page route.
 */
export const refFrom = (params: RefParams) => {
  return Effect.fromResult(requireGenerationRef(params.draftId, params.requestId));
};

/**
 * Requires a same-origin POST before a form action changes anything.
 */
export const requireWrite = (page: PageRequest) => {
  return Effect.fromResult(requireApiWrite(page.guarded, page.url));
};

/**
 * Redirects a completed form submission so a reload does not submit it again.
 */
export const redirect = (location: string) => {
  return HttpServerResponse.redirect(location, { headers: { 'cache-control': 'private, no-store' }, status: 303 });
};

/**
 * The route label of a page's logs: the first path segment, never the ids that follow it.
 */
const pageRoute = (request: Request) => {
  const section = Option.flatMap(requestUrl(request), (url) => {
    return Option.flatMap(Array.get(String.split(url.pathname, '/'), 1), presentText);
  });

  if (Option.isNone(section)) {
    return 'remix/home';
  }

  return `remix/${section.value}`;
};

/**
 * Streams a page inside the Studio document; hydrated components load from the versioned Studio script.
 */
export const renderDocument = Effect.fnUntraced(function* (page: PageRequest, view: PageView) {
  const { assets, request } = page;
  const nonce = yield* randomUuid;
  const context = yield* Effect.context();
  const runSync = Effect.runSyncWith(context);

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
      runSync(reportDefect(Cause.die(error)).pipe(Effect.annotateLogs({ route: 'remix/render' })));
    },
    resolveClientEntry: (entryId) => {
      return { exportName: clientExportName(entryId), href: `${studioRoutes.script.href()}?v=${assets.version}` };
    },
    signal: request.signal,
  });

  return privatePage(body, { nonce, status: view.status ?? 200 });
});

/**
 * Builds a page program for the request it answers.
 */
type PageBuilder = (page: PageRequest) => PageProgram;

/**
 * Authenticates the request and runs the page program on the signed-in user's Studio layer.
 */
const userPage = Effect.fnUntraced(function* (options: FrontendOptions, request: Request, build: PageBuilder) {
  const guarded = HttpServerRequest.fromWeb(request);
  const url = yield* Effect.fromResult(requireRequestUrl(request.url));
  const user = yield* Effect.fromResult(requireAuthenticatedUser(guarded));

  return yield* asUser(user, build({ assets: options, guarded, request, url }));
});

/**
 * Runs a page program for the signed-in user and turns its typed failures into error responses.
 */
const authorizedPage = Effect.fnUntraced(function* (options: FrontendOptions, request: Request, build: PageBuilder) {
  const outcome = yield* Effect.result(userPage(options, request, build));

  if (Result.isFailure(outcome)) {
    return errorResponse(outcome.failure);
  }

  return outcome.success;
});

/**
 * Runs a page program at the Remix boundary in its own span; its logs carry the method and route, and defects become
 * an opaque, reported 500.
 */
export const runPage = (options: FrontendOptions, request: Request, build: PageBuilder) => {
  const page = authorizedPage(options, request, build).pipe(
    Effect.catchCause(defectResponse),
    Effect.map(HttpServerResponse.toWeb),
    Effect.annotateLogs({ method: request.method, route: pageRoute(request) }),
    Effect.withLogSpan('request'),
    Effect.withSpan('Page.run'),
  );

  return options.run(page, request.signal);
};
