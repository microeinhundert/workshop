import { NodeHttpServer } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, ConfigProvider, Effect, Function, Layer, Match, type Option, Ref, type Schema, Struct } from 'effect';
import { Digest } from 'effect/crypto';
import { Headers, HttpRouter, HttpServer, type HttpServerRequest, HttpServerResponse } from 'effect/http';

import { GitHub } from '#src/shared/api/github.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';
import { assetBody, JOB_ENVIRONMENT, releaseBody, releaseOn } from '#tests/helpers/scripted-github.ts';

/**
 * The release files are uploaded to.
 */
export const UPLOAD_RELEASE = 7;

/**
 * The name files are uploaded under.
 */
export const UPLOAD_NAME = 'widgets-1.3.0.zip';

/**
 * What the server saw of a request: its method and path, and the headers the cases ask about, none where it had none.
 */
export interface SeenRequest {
  readonly authorization: Option.Option<string>;
  readonly length: Option.Option<string>;
  readonly request: string;
  readonly transfer: Option.Option<string>;
}

/**
 * How a server answers a request.
 */
export type Answering = (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>;

/**
 * How the server answers the requests of an upload other than reading the release.
 */
interface UploadAnswers {
  readonly onDelete?: Answering;
  readonly onUpload: Answering;
}

/**
 * A server on a free loopback port that records what it sees of every request before it answers it.
 */
export const recordingServer = Effect.fnUntraced(function* (answer: (origin: string) => Answering) {
  const seen = yield* Ref.make<readonly SeenRequest[]>([]);

  /**
   * Records the request, then answers it.
   */
  const handle = Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
    yield* Ref.update(
      seen,
      Array.append<SeenRequest>({
        authorization: Headers.get(request.headers, 'authorization'),
        length: Headers.get(request.headers, 'content-length'),
        request: `${request.method} ${request.url}`,
        transfer: Headers.get(request.headers, 'transfer-encoding'),
      }),
    );

    const origin = `http://${request.headers.host}`;

    return yield* answer(origin)(request);
  });

  const services = yield* HttpRouter.serve(HttpRouter.add('*', '/*', handle), {
    disableListenLog: true,
    disableLogger: true,
  }).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.build);

  return {
    origin: yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(services)),
    seen: Ref.get(seen),
  };
});

/**
 * A JSON answer of a status.
 */
export const answerJson = (status: number, body: Schema.Json) => {
  return HttpServerResponse.json(body, {
    status,
  }).pipe(Effect.orDie);
};

/**
 * What GitHub recorded of an upload, where a case has it differ from a whole asset without a digest.
 */
interface RecordedFacts {
  readonly digest?: string;
  readonly size?: number;
  readonly state?: string;
}

/**
 * GitHub's answer to an upload it took: the asset as the REST API gives it, with the given facts of its record.
 */
export const answerAsset = (facts: RecordedFacts) => {
  return answerJson(201, Struct.assign(assetBody(attachedAsset(UPLOAD_RELEASE, UPLOAD_NAME)), facts));
};

/**
 * Takes an upload as GitHub does: reads it whole and records its size and its digest, computed with Web Crypto.
 */
export const takeUpload = Effect.fnUntraced(
  function* (request: HttpServerRequest.HttpServerRequest) {
    const digest = yield* Digest.Digest;
    const body = yield* request.arrayBuffer;
    const bytes = new Uint8Array(body);
    const hex = yield* digest.digestHex(Digest.sha256, bytes);

    return yield* answerAsset({
      digest: `sha256:${hex}`,
      size: bytes.length,
    });
  },
  Effect.orDie,
  provideBuilt(Digest.layerWebCrypto),
);

/**
 * A GitHub of the case's own on a free loopback port: it answers the release with itself as its upload host, and
 * uploads and deletions as the case says (a deletion with 204 where it says nothing).
 */
export const uploadServer = ({ onDelete = Function.constant(Effect.succeed(HttpServerResponse.empty())), onUpload }: UploadAnswers) => {
  return recordingServer((origin) => {
    const release = Struct.assign(releaseBody(releaseOn('widgets@1.3.0', UPLOAD_RELEASE)), {
      upload_url: `${origin}/upload{?name,label}`,
    });

    return (request) => {
      return Match.value(request.method).pipe(
        Match.when('POST', () => {
          return onUpload(request);
        }),
        Match.when('DELETE', () => {
          return onDelete(request);
        }),
        Match.orElse(() => {
          return answerJson(200, release);
        }),
      );
    };
  });
};

/**
 * Runs an effect against the live GitHub service at the given address, over real connections, in a job's environment.
 */
export const overServer = (origin: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(
      Effect.provideServiceEffect(GitHub, Effect.orDie(GitHub.make)),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({
          env: Struct.assign(JOB_ENVIRONMENT, {
            GITHUB_API_URL: origin,
          }),
        }),
      ),
    );
  };
};
