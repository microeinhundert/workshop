import { NodeHttpServer } from '@effect/platform-node';
import { isJsonArray, isJsonObject, LookupTable, provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Effect, Function, Layer, Option, pipe, Predicate, Record, Ref, Result, Schema, String, Struct } from 'effect';
import { Digest } from 'effect/crypto';
import { HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse, Url } from 'effect/http';

/**
 * JSON answers by the request they are for: `GET /releases`, or `GET /deployments?environment=widgets/prod`, below the
 * repository `acme/widgets`; `NPM /@acme/widgets` on the registry. A read without one answers 404.
 */
export type PlatformAnswers = {
  readonly [Request in string]: Schema.Json;
};

/**
 * The path GitHub answers for the example's repository below.
 */
const REPOSITORY_PATH = '/repos/acme/widgets';

/**
 * The path the npm registry answers below.
 */
const REGISTRY_PATH = '/npm';

/**
 * The query of a request's address.
 */
const QUERY = /\?.*$/u;

/**
 * The base a request's path is read against.
 */
const LOOPBACK = 'http://127.0.0.1';

/**
 * Where the answers say files are uploaded, in place of the stand-in's own address, which no example knows.
 */
const UPLOAD_ORIGIN = 'http://uploads.invalid';

/**
 * The path files are uploaded below.
 */
const UPLOAD_PATH = '/upload/';

/**
 * The query parameters release-kit pages a listing with, which name no other listing.
 */
const PAGING = ['page', 'per_page'];

/**
 * The status of a refusal.
 */
const FORBIDDEN = 403;

/**
 * What GitHub answers of a repository nothing was released from, which the answers of an example replace.
 */
const EMPTY_REPOSITORY = {
  'GET /': {
    default_branch: 'main',
    owner: {
      type: 'User',
    },
    visibility: 'public',
  },
  'GET /actions/runs/4242': {
    path: '.github/workflows/release.yml',
  },
  'GET /actions/secrets': {
    secrets: [],
    total_count: 0,
  },
  'GET /environments': {
    environments: [],
    total_count: 0,
  },
  'GET /pulls': [],
  'GET /releases': [],
  'GET /user': {
    id: 1,
  },
} as const satisfies PlatformAnswers;

/**
 * The listings GitHub answers with nothing in them, whichever environment they are of, by the last word of their path.
 */
const EMPTY_LISTINGS = LookupTable.make({
  'deployment-branch-policies': {
    branch_policies: [],
    total_count: 0,
  },
  deployments: [],
});

/**
 * A request that changes something on GitHub, with the body it carries.
 */
export interface RecordedWrite {
  readonly body: string;
  readonly request: string;
}

/**
 * The address the files of a release are uploaded to, as GitHub names it on the release.
 */
export const uploadAddress = (release: number) => {
  return `${UPLOAD_ORIGIN}${UPLOAD_PATH}${release}{?name,label}`;
};

/**
 * Encodes an answer.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * What a stand-in for the example's platforms holds: its answers, and what it was sent.
 */
interface StandIn {
  readonly answers: PlatformAnswers;
  readonly uploads: Ref.Ref<readonly Schema.JsonObject[]>;
  readonly writes: Ref.Ref<readonly RecordedWrite[]>;
}

/**
 * The query of an address as answers name it: without the paging.
 */
const queryWords = (url: URL) => {
  const words = Array.filterMap(Array.fromIterable(url.searchParams), ([name, value]) => {
    if (Array.contains(PAGING, name)) {
      return Result.failVoid;
    }

    return Result.succeed(`${name}=${value}`);
  });

  return Array.match(words, {
    onEmpty: Function.constant(''),
    onNonEmpty: (some) => {
      return `?${Array.join(some, '&')}`;
    },
  });
};

/**
 * The name an answer is kept under: the method, the path below the repository or the registry, and the query.
 */
const requestKey = (method: string, url: URL) => {
  const path = decodeURIComponent(url.pathname);

  if (pipe(path, String.startsWith(`${REGISTRY_PATH}/`))) {
    return `NPM ${pipe(path, String.replace(REGISTRY_PATH, ''))}`;
  }

  const below = pipe(path, String.replace(REPOSITORY_PATH, ''));

  return `${method} ${pipe(below, String.startsWith('/')) ? below : '/'}${queryWords(url)}`;
};

/**
 * The empty listing a read asks for, if it asks for one.
 */
const emptyListing = (key: string): Option.Option<Schema.Json> => {
  if (!pipe(key, String.startsWith('GET '))) {
    return Option.none();
  }

  const words = pipe(key, String.replace(QUERY, ''), String.split('/'));

  return EMPTY_LISTINGS.lookup(Array.lastNonEmpty(words));
};

/**
 * The answer for a request: its own, that of the request without its query, or an empty listing.
 */
const answerFor = (answers: PlatformAnswers, key: string) => {
  return pipe(
    Record.get(answers, key),
    Option.orElse(() => {
      return Record.get(answers, pipe(key, String.replace(QUERY, '')));
    }),
    Option.orElse(() => {
      return emptyListing(key);
    }),
  );
};

/**
 * An answer with the uploaded files on the release it is, or on each it lists. A release has the list `assets`.
 */
const withUploads = (answer: Schema.Json, uploads: readonly Schema.JsonObject[]): Schema.Json => {
  if (isJsonArray(answer)) {
    return Array.map(answer, (entry) => {
      return withUploads(entry, uploads);
    });
  }

  if (!isJsonObject(answer)) {
    return answer;
  }

  const { assets } = answer;

  if (!isJsonArray(assets)) {
    return answer;
  }

  return Struct.assign(answer, {
    assets: Array.appendAll(assets, uploads),
  });
};

/**
 * The status of an answer: that of a refusal where it names a page of GitHub's documentation, as refusals do.
 */
const statusOf = (answer: Schema.Json) => {
  if (isJsonObject(answer) && Predicate.hasProperty(answer, 'documentation_url')) {
    return FORBIDDEN;
  }

  return 200;
};

/**
 * The status of a request no answer is kept for: a read finds nothing, and a write is done without a word.
 */
const missingStatus = (key: string) => {
  if (pipe(key, String.startsWith('GET ')) || pipe(key, String.startsWith('NPM '))) {
    return 404;
  }

  return 204;
};

/**
 * Takes a file as GitHub does: whole, under the name the request gives it and with its digest.
 */
const takeUpload = Effect.fnUntraced(function* ({ uploads }: StandIn, request: HttpServerRequest.HttpServerRequest, url: URL) {
  const digest = yield* Digest.Digest;
  const body = yield* request.arrayBuffer;
  const hex = yield* digest.digestHex(Digest.sha256, new Uint8Array(body));

  const asset = {
    created_at: '2026-03-02T09:14:00Z',
    digest: `sha256:${hex}`,
    id: 1,
    name: url.searchParams.get('name'),
    size: body.byteLength,
    state: 'uploaded',
    uploader: {
      login: 'octocat',
    },
  };

  yield* Ref.update(uploads, Array.append<Schema.JsonObject>(asset));

  return yield* HttpServerResponse.json(asset, {
    status: 201,
  });
}, provideBuilt(Digest.layerWebCrypto));

/**
 * Answers a read or a write with the answer kept for it, or a read with 404 and a write with nothing.
 */
const giveAnswer = Effect.fnUntraced(function* ({ answers, uploads }: StandIn, key: string, host: string) {
  const answer = answerFor(answers, key);

  if (Option.isNone(answer)) {
    return HttpServerResponse.empty({
      status: missingStatus(key),
    });
  }

  const taken = yield* Ref.get(uploads);
  const text = yield* encodeJson(withUploads(answer.value, taken));

  return HttpServerResponse.text(pipe(text, String.replaceAll(UPLOAD_ORIGIN, `http://${host}`)), {
    contentType: 'application/json',
    status: statusOf(answer.value),
  });
});

/**
 * Answers a request: an upload with the file it took, any other with {@link giveAnswer}, a write once it is recorded.
 */
const respond = (standIn: StandIn) => {
  return Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
    const url = yield* Effect.fromResult(Url.fromString(request.url, LOOPBACK));

    if (pipe(url.pathname, String.startsWith(UPLOAD_PATH))) {
      return yield* takeUpload(standIn, request, url);
    }

    const key = requestKey(request.method, url);

    if (request.method !== 'GET') {
      const body = yield* request.text;

      yield* Ref.update(
        standIn.writes,
        Array.append<RecordedWrite>({
          body,
          request: key,
        }),
      );
    }

    return yield* giveAnswer(standIn, key, request.headers.host ?? '');
  }, Effect.orDie);
};

/**
 * A stand-in for GitHub and the npm registry on the loopback address, for as long as the
 * scope lasts: its address, that of its registry, and what was written to GitHub.
 */
export const standInGitHub = Effect.fnUntraced(function* (answers: PlatformAnswers) {
  const uploads = yield* Ref.make<readonly Schema.JsonObject[]>([]);
  const writes = yield* Ref.make<readonly RecordedWrite[]>([]);

  const answering = respond({
    answers: Struct.assign(EMPTY_REPOSITORY, answers),
    uploads,
    writes,
  });

  const services = yield* HttpRouter.serve(HttpRouter.add('*', '/*', answering), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.build);

  const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(services));

  return {
    origin,
    registry: String.concat(origin, REGISTRY_PATH),
    writes: Ref.get(writes),
  };
});
