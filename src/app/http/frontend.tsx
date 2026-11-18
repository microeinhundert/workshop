import { Cause, Effect, Result, Schema } from 'effect';
import { createElement } from 'remix/component';
import type { RemixNode } from 'remix/component';
import { renderToStream } from 'remix/component/server';
import { createMatcher } from 'remix/route-pattern/match';
import { createController, createRouter } from 'remix/router';

import { defectResponse, reportDefect } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { requireApiWrite, requireAuthenticatedUser } from '@/app/http/request-guards';
import { errorResponse, privatePage } from '@/app/http/responses';
import { present } from '@/app/mcp/tool-presenter';
import type { StudioLayer } from '@/app/studio-layer';
import { CompositionService } from '@/app/studio-service';
import { Connection } from '@/features/connections/ui/connection';
import { Gallery } from '@/features/generations/ui/gallery';
import { Group } from '@/features/generations/ui/group';
import { ResultView } from '@/features/results/ui/result';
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
  styles: Record<'shared' | 'gallery' | 'group' | 'connection' | 'result', string>;
  version: string;
}

export interface FrontendOptions extends FrontendAssets {
  layerFor: (user: string) => StudioLayer;
}

const formBody = (request: Request) => {
  return Effect.tryPromise({
    try: async () => request.formData(),
    catch: () => new ValidationError('Invalid Studio form'),
  });
};

const refFrom = (params: { draftId: string; requestId: string }) => {
  return Effect.fromResult(GenerationRef.make(params.draftId, params.requestId));
};

/** Page controllers are the Remix boundary. They resolve data directly from the Effect use cases. */
export function createStudioFrontend(options: FrontendOptions) {
  const assetHref = `${studioRoutes.script.href()}?v=${options.version}`;
  const groupMatcher = createMatcher(studioRoutes.group.pattern);
  const document = (request: Request, kind: Exclude<keyof FrontendAssets['styles'], 'shared'>, title: string, node: RemixNode, status = 200) => {
    const nonce = crypto.randomUUID();
    const html = createElement(
      StudioDocument,
      {
        active: kind === 'connection' ? 'connection' : 'library',
        assetHref: `${studioRoutes.boot.href()}?v=${options.version}`,
        nonce,
        styles: options.styles.shared + '\n' + options.styles[kind],
        title,
      },
      node,
    );
    const body = renderToStream(html, {
      frameSrc: request.url,
      nonce,
      onError: (error) => {
        Effect.runSync(reportDefect(Cause.die(error), request, 'remix/render'));
      },
      resolveClientEntry: (entryId) => ({
        href: assetHref,
        exportName: entryId.split('#')[1],
      }),
      signal: request.signal,
    });
    return privatePage(body, { nonce, status });
  };
  const run = async (request: Request, program: Effect.Effect<Response, InboundFailure | StudioFailure, CompositionService>) => {
    return Effect.runPromise(
      Effect.gen(function* () {
        const user = yield* Effect.fromResult(requireAuthenticatedUser(request));
        return yield* program.pipe(Effect.provide(options.layerFor(user)));
      }).pipe(
        Effect.catch((error) => Effect.succeed(errorResponse(error))),
        Effect.catchCause((cause) => defectResponse(cause, request, 'remix/' + (new URL(request.url).pathname.split('/')[1] || 'home'))),
      ),
      { signal: request.signal },
    );
  };
  const gallery = (request: Request, message?: string, status = 200) => {
    return Effect.gen(function* () {
      const studio = yield* CompositionService,
        url = new URL(request.url),
        cursor = url.searchParams.get('cursor') || undefined;
      const data = yield* present(yield* studio.listGenerations(cursor), url.origin);
      const page = yield* Schema.decodeUnknownEffect(GalleryPageSchema)(data).pipe(Effect.mapError(() => new ValidationError('Saved gallery data is invalid')));
      return document(request, 'gallery', 'Your generations', createElement(Gallery, { page, requestCursor: cursor, message }), status);
    });
  };
  const connection = (request: Request, message?: string, error = false, status = error ? 400 : 200) => {
    return Effect.gen(function* () {
      const studio = yield* CompositionService,
        state = yield* studio.status();
      return document(request, 'connection', 'Connection', createElement(Connection, { connected: state.connected, message, error }), status);
    });
  };
  const group = (request: Request, ref: GenerationRef, pollCursor?: number, message?: string) => {
    return Effect.gen(function* () {
      const studio = yield* CompositionService;
      const outcome = yield* Effect.result(pollCursor === undefined ? studio.bulkStatus(ref) : studio.pollBulk(ref, pollCursor));
      const value = Result.isFailure(outcome) ? yield* studio.bulkStatus(ref) : outcome.success;
      const state = yield* present(value, new URL(request.url).origin).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(GroupStateSchema)),
        Effect.mapError(() => new ValidationError('Saved group data is invalid')),
      );
      return document(
        request,
        'group',
        'Generation group',
        createElement(Group, {
          state,
          message: Result.isFailure(outcome) ? outcome.failure.message : message,
        }),
      );
    });
  };
  const write = (request: Request) => {
    return Effect.fromResult(requireApiWrite(request, new URL(request.url)));
  };
  const remove = async (request: Request, params: { draftId: string; requestId: string }, bulk: boolean) => {
    return run(
      request,
      Effect.gen(function* () {
        yield* write(request);
        const ref = yield* refFrom(params),
          body = yield* formBody(request),
          studio = yield* CompositionService;
        let destination = studioRoutes.generations.href();
        const returnTo = body.get('returnTo');
        if (!bulk && typeof returnTo === 'string' && returnTo.startsWith('/batches/')) {
          const candidate = groupMatcher.match(returnTo, { baseURL: request.url });
          if (candidate) {
            const target = yield* refFrom(candidate.params);
            const saved = yield* Effect.result(studio.bulkStatus(target));
            if (Result.isSuccess(saved) && target.draftId === ref.draftId && saved.success.items.some((item) => item.request_id === ref.requestId)) destination = studioRoutes.group.href(candidate.params);
          }
        }
        const result = yield* Effect.result(bulk ? studio.deleteBulk(ref) : studio.deleteGeneration(ref));
        if (Result.isFailure(result)) return yield* gallery(request, result.failure.message, errorResponse(result.failure).status);
        return new Response(null, {
          status: 303,
          headers: { location: destination, 'cache-control': 'private, no-store' },
        });
      }),
    );
  };
  const scriptResponse = (body: string, immutable: boolean) => {
    return new Response(body, {
      headers: {
        'content-type': 'text/javascript;charset=utf-8',
        'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  };
  const serveScript = (request: Request, body: string) => {
    const version = new URL(request.url).searchParams.get('v');
    return version && version !== options.version
      ? new Response('Not found', {
          headers: { 'cache-control': 'no-store' },
          status: 404,
        })
      : scriptResponse(body, Boolean(version));
  };
  const router = createRouter();
  router.map(
    studioRoutes,
    createController(studioRoutes, {
      actions: {
        boot: ({ request }) => serveScript(request, options.boot),
        chunk: ({ params }) => {
          const body = Object.hasOwn(options.chunks, params.name + '.js') ? options.chunks[params.name + '.js'] : undefined;
          return body === undefined
            ? new Response('Not found', {
                status: 404,
                headers: { 'cache-control': 'no-store' },
              })
            : scriptResponse(body, true);
        },
        connect: async ({ request }) =>
          run(
            request,
            Effect.gen(function* () {
              yield* write(request);
              const body = yield* formBody(request),
                studio = yield* CompositionService,
                key = body.get('key');
              if (typeof key !== 'string') return yield* connection(request, 'Enter a valid BFL API key.', true);
              const outcome = yield* Effect.result(studio.connect(key));
              if (Result.isFailure(outcome)) return yield* connection(request, outcome.failure.message, true, errorResponse(outcome.failure).status);
              return new Response(null, {
                status: 303,
                headers: {
                  location: studioRoutes.connection.href() + '?notice=connected',
                  'cache-control': 'private, no-store',
                },
              });
            }),
          ),
        connection: async ({ request }) => {
          const notice = new URL(request.url).searchParams.get('notice');
          return run(
            request,
            connection(request, notice === 'connected' ? 'You’re connected. Return to your ChatGPT conversation to continue.' : notice === 'removed' ? 'Saved key removed. You can reconnect at any time.' : undefined),
          );
        },
        deleteGeneration: async ({ request, params }) => remove(request, params, false),
        deleteGroup: async ({ request, params }) => remove(request, params, true),
        disconnect: async ({ request }) =>
          run(
            request,
            Effect.gen(function* () {
              yield* write(request);
              const studio = yield* CompositionService;
              yield* studio.disconnect();
              return new Response(null, {
                status: 303,
                headers: {
                  location: studioRoutes.connection.href() + '?notice=removed',
                  'cache-control': 'private, no-store',
                },
              });
            }),
          ),
        generations: async ({ request }) => run(request, gallery(request)),
        group: async ({ request, params }) =>
          run(
            request,
            Effect.gen(function* () {
              return yield* group(request, yield* refFrom(params));
            }),
          ),
        home: async ({ request }) => run(request, gallery(request)),
        pollGroup: async ({ request, params }) =>
          run(
            request,
            Effect.gen(function* () {
              yield* write(request);
              const body = yield* formBody(request),
                input = Number(body.get('poll_cursor') ?? 0);
              return yield* group(request, yield* refFrom(params), input);
            }),
          ),
        result: async ({ request, params }) =>
          run(
            request,
            Effect.gen(function* () {
              const ref = yield* refFrom(params),
                studio = yield* CompositionService,
                value = yield* studio.preview(ref);
              return document(
                request,
                'result',
                'Your composition',
                createElement(ResultView, {
                  draftId: ref.draftId,
                  requestId: ref.requestId,
                  mime: value.result.mime,
                  sizeBytes: value.result.size_bytes,
                  prompt: value.prompt_details,
                  ...value.image_dimensions,
                }),
              );
            }),
          ),
        script: ({ request }) => serveScript(request, options.script),
      },
    }),
  );
  return async (request: Request) => {
    return router.fetch(request);
  };
}
