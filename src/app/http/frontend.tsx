import { Cause, Effect, Option, Record, Result, Schema } from 'effect';
import { createElement, type RemixNode } from 'remix/component';
import { renderToStream } from 'remix/component/server';
import { createMatcher } from 'remix/route-pattern/match';
import { createController, createRouter } from 'remix/router';

import { defectResponse, reportDefect } from '@/app/http/defect-response';
import type { InboundFailure } from '@/app/http/errors';
import { requireApiWrite, requireAuthenticatedUser } from '@/app/http/request-guards';
import { errorResponse, privatePage } from '@/app/http/responses';
import { present } from '@/app/mcp/tool-presenter';
import type { StudioLayer } from '@/app/studio-layer';
import { CompositionService, type Studio } from '@/app/studio-service';
import type { StudioData } from '@/app/transport-data';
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
  styles: Record<'connection' | 'gallery' | 'group' | 'result' | 'shared', string>;
  version: string;
}

export interface FrontendOptions extends FrontendAssets {
  layerFor: (user: string) => StudioLayer;
}

type PageKind = Exclude<keyof FrontendAssets['styles'], 'shared'>;

type PageProgram = Effect.Effect<Response, InboundFailure | StudioFailure, CompositionService>;

interface RefParams {
  draftId: string;
  requestId: string;
}

const CONNECTION_NOTICES: Record.ReadonlyRecord<string, string> = {
  connected: 'You’re connected. Return to your ChatGPT conversation to continue.',
  removed: 'Saved key removed. You can reconnect at any time.',
};

const GROUP_MATCHER = createMatcher(studioRoutes.group.pattern);

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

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

const refFrom = (params: RefParams) => {
  return Effect.fromResult(GenerationRef.make(params.draftId, params.requestId));
};

const requireWrite = (request: Request) => {
  return Effect.fromResult(requireApiWrite(request, new URL(request.url)));
};

const nonEmptySearchParam = (url: URL, name: string) => {
  return Option.filter(Option.fromNullishOr(url.searchParams.get(name)), (value) => {
    return value !== '';
  });
};

const connectionNotice = (url: URL) => {
  const notice = url.searchParams.get('notice');
  if (notice === null) {
    return Option.none<string>();
  }
  return Record.get(CONNECTION_NOTICES, notice);
};

const defectRoute = (request: Request) => {
  const section = new URL(request.url).pathname.split('/')[1];
  if (section === undefined || section === '') {
    return 'remix/home';
  }
  return `remix/${section}`;
};

const redirect = (location: string) => {
  return new Response(null, {
    headers: { 'cache-control': 'private, no-store', location },
    status: 303,
  });
};

const notFound = () => {
  return new Response('Not found', {
    headers: { 'cache-control': 'no-store' },
    status: 404,
  });
};

const scriptResponse = (body: string, isImmutable: boolean) => {
  return new Response(body, {
    headers: {
      'cache-control': isImmutable ? IMMUTABLE_CACHE : 'no-store',
      'content-type': 'text/javascript;charset=utf-8',
      'x-content-type-options': 'nosniff',
    },
  });
};

const refreshGroup = (studio: Studio, ref: GenerationRef, pollCursor: number | undefined) => {
  if (pollCursor === undefined) {
    return studio.bulkStatus(ref);
  }
  return studio.pollBulk(ref, pollCursor);
};

const decodeGroupState = Effect.fnUntraced(function* (data: StudioData, origin: string) {
  const presented = yield* present(data, origin);
  return yield* Schema.decodeUnknownEffect(GroupStateSchema)(presented);
});

const isGroupMember = Effect.fnUntraced(function* (studio: Studio, group: GenerationRef, member: GenerationRef) {
  const saved = yield* Effect.result(studio.bulkStatus(group));
  if (Result.isFailure(saved) || group.draftId !== member.draftId) {
    return false;
  }
  return saved.success.items.some((item) => {
    return item.request_id === member.requestId;
  });
});

/** Returns to the owning group page after deleting one of its members, when the form asked for it. */
const groupReturnTarget = Effect.fnUntraced(function* (request: Request, studio: Studio, ref: GenerationRef, returnTo: FormDataEntryValue | null) {
  if (typeof returnTo !== 'string' || !returnTo.startsWith('/batches/')) {
    return Option.none<string>();
  }
  const candidate = GROUP_MATCHER.match(returnTo, { baseURL: request.url });
  if (candidate === null) {
    return Option.none<string>();
  }
  const group = yield* refFrom(candidate.params);
  if (!(yield* isGroupMember(studio, group, ref))) {
    return Option.none<string>();
  }
  return Option.some(studioRoutes.group.href(candidate.params));
});

/** Page controllers are the Remix boundary. They resolve data directly from the Effect use cases. */
export const createStudioFrontend = (options: FrontendOptions) => {
  const assetHref = `${studioRoutes.script.href()}?v=${options.version}`;

  const document = (request: Request, kind: PageKind, title: string, node: RemixNode, status = 200) => {
    const nonce = crypto.randomUUID();
    const html = createElement(
      StudioDocument,
      {
        active: kind === 'connection' ? 'connection' : 'library',
        assetHref: `${studioRoutes.boot.href()}?v=${options.version}`,
        nonce,
        styles: `${options.styles.shared}\n${options.styles[kind]}`,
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
      resolveClientEntry: (entryId) => {
        return { exportName: entryId.split('#')[1] ?? '', href: assetHref };
      },
      signal: request.signal,
    });
    return privatePage(body, { nonce, status });
  };

  const authorizedPage = Effect.fnUntraced(function* (request: Request, program: PageProgram) {
    const outcome = yield* Effect.result(
      Effect.gen(function* () {
        const user = yield* Effect.fromResult(requireAuthenticatedUser(request));
        return yield* program.pipe(Effect.provide(options.layerFor(user)));
      }),
    );
    if (Result.isFailure(outcome)) {
      return errorResponse(outcome.failure);
    }
    return outcome.success;
  });

  const run = async (request: Request, program: PageProgram) => {
    const page = authorizedPage(request, program).pipe(
      Effect.catchCause((cause) => {
        return defectResponse(cause, request, defectRoute(request));
      }),
    );
    return await Effect.runPromise(page, { signal: request.signal });
  };

  const gallery = Effect.fnUntraced(function* (request: Request, message?: string, status?: number) {
    const studio = yield* CompositionService;
    const url = new URL(request.url);
    const cursor = Option.getOrUndefined(nonEmptySearchParam(url, 'cursor'));
    const data = yield* present(yield* studio.listGenerations(cursor), url.origin);
    const page = yield* Schema.decodeUnknownEffect(GalleryPageSchema)(data).pipe(
      Effect.mapError(() => {
        return new ValidationError('Saved gallery data is invalid');
      }),
    );
    // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
    const view = createElement(Gallery, { message, page, requestCursor: cursor });
    return document(request, 'gallery', 'Your generations', view, status ?? 200);
  });

  const connection = Effect.fnUntraced(function* (request: Request, message: string | undefined, failureStatus?: number) {
    const studio = yield* CompositionService;
    const state = yield* studio.status();
    // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
    const view = createElement(Connection, { connected: state.connected, error: failureStatus !== undefined, message });
    return document(request, 'connection', 'Connection', view, failureStatus ?? 200);
  });

  const renderGroup = Effect.fnUntraced(function* (request: Request, data: StudioData, message: string | undefined) {
    const state = yield* decodeGroupState(data, new URL(request.url).origin).pipe(
      Effect.mapError(() => {
        return new ValidationError('Saved group data is invalid');
      }),
    );
    // oxlint-disable-next-line eslint/sort-keys -- hydrated props are serialized into the page markup in this key order
    const view = createElement(Group, { message, state });
    return document(request, 'group', 'Generation group', view);
  });

  const group = Effect.fnUntraced(function* (request: Request, ref: GenerationRef, pollCursor?: number, message?: string) {
    const studio = yield* CompositionService;
    const outcome = yield* Effect.result(refreshGroup(studio, ref, pollCursor));
    if (Result.isFailure(outcome)) {
      const saved = yield* studio.bulkStatus(ref);
      return yield* renderGroup(request, saved, outcome.failure.message);
    }
    return yield* renderGroup(request, outcome.success, message);
  });

  const result = Effect.fnUntraced(function* (request: Request, params: RefParams) {
    const ref = yield* refFrom(params);
    const studio = yield* CompositionService;
    const preview = yield* studio.preview(ref);
    const view = createElement(ResultView, {
      draftId: ref.draftId,
      mime: preview.result.mime,
      prompt: preview.prompt_details,
      requestId: ref.requestId,
      sizeBytes: preview.result.size_bytes,
      ...preview.image_dimensions,
    });
    return document(request, 'result', 'Your composition', view);
  });

  const pollGroup = Effect.fnUntraced(function* (request: Request, params: RefParams) {
    yield* requireWrite(request);
    const body = yield* formBody(request);
    const pollCursor = Number(body.get('poll_cursor') ?? 0);
    return yield* group(request, yield* refFrom(params), pollCursor);
  });

  const connect = Effect.fnUntraced(function* (request: Request) {
    yield* requireWrite(request);
    const body = yield* formBody(request);
    const studio = yield* CompositionService;
    const key = body.get('key');
    if (typeof key !== 'string') {
      return yield* connection(request, 'Enter a valid BFL API key.', 400);
    }
    const outcome = yield* Effect.result(studio.connect(key));
    if (Result.isFailure(outcome)) {
      return yield* connection(request, outcome.failure.message, errorResponse(outcome.failure).status);
    }
    return redirect(`${studioRoutes.connection.href()}?notice=connected`);
  });

  const disconnect = Effect.fnUntraced(function* (request: Request) {
    yield* requireWrite(request);
    const studio = yield* CompositionService;
    yield* studio.disconnect();
    return redirect(`${studioRoutes.connection.href()}?notice=removed`);
  });

  const remove = Effect.fnUntraced(function* (request: Request, params: RefParams, isGroup: boolean) {
    yield* requireWrite(request);
    const ref = yield* refFrom(params);
    const body = yield* formBody(request);
    const studio = yield* CompositionService;
    const returnTarget = isGroup ? Option.none<string>() : yield* groupReturnTarget(request, studio, ref, body.get('returnTo'));
    const outcome = yield* Effect.result(isGroup ? studio.deleteBulk(ref) : studio.deleteGeneration(ref));
    if (Result.isFailure(outcome)) {
      return yield* gallery(request, outcome.failure.message, errorResponse(outcome.failure).status);
    }
    return redirect(
      Option.getOrElse(returnTarget, () => {
        return studioRoutes.generations.href();
      }),
    );
  });

  const serveScript = (request: Request, body: string) => {
    const version = new URL(request.url).searchParams.get('v');
    const isVersioned = version !== null && version !== '';
    if (isVersioned && version !== options.version) {
      return notFound();
    }
    return scriptResponse(body, isVersioned);
  };

  const serveChunk = (name: string) => {
    const chunk = Record.get(options.chunks, `${name}.js`);
    if (Option.isNone(chunk)) {
      return notFound();
    }
    return scriptResponse(chunk.value, true);
  };

  const router = createRouter();
  router.map(
    studioRoutes,
    createController(studioRoutes, {
      actions: {
        boot: ({ request }) => {
          return serveScript(request, options.boot);
        },
        chunk: ({ params }) => {
          return serveChunk(params.name);
        },
        connect: async ({ request }) => {
          return await run(request, connect(request));
        },
        connection: async ({ request }) => {
          return await run(request, connection(request, Option.getOrUndefined(connectionNotice(new URL(request.url)))));
        },
        deleteGeneration: async ({ params, request }) => {
          return await run(request, remove(request, params, false));
        },
        deleteGroup: async ({ params, request }) => {
          return await run(request, remove(request, params, true));
        },
        disconnect: async ({ request }) => {
          return await run(request, disconnect(request));
        },
        generations: async ({ request }) => {
          return await run(request, gallery(request));
        },
        group: async ({ params, request }) => {
          return await run(
            request,
            Effect.gen(function* () {
              return yield* group(request, yield* refFrom(params));
            }),
          );
        },
        home: async ({ request }) => {
          return await run(request, gallery(request));
        },
        pollGroup: async ({ params, request }) => {
          return await run(request, pollGroup(request, params));
        },
        result: async ({ params, request }) => {
          return await run(request, result(request, params));
        },
        script: ({ request }) => {
          return serveScript(request, options.script);
        },
      },
    }),
  );
  return async (request: Request) => {
    return await router.fetch(request);
  };
};
