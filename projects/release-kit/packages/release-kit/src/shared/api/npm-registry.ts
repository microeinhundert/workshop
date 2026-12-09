import { Array, Duration, Effect, Function, Option, pipe, Record, Schema, String } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { answerOfStatusFailure, HTTP_PAUSES, REQUEST_TIMEOUT, TRANSIENT_TRIES, withResponsesFailed } from '#src/shared/api/transient-retry.ts';
import { NpmCommandFailed, NpmUnavailable } from '#src/shared/model/npm-failures.ts';

/**
 * The registry release-kit reads unless `npm_config_registry` names another.
 */
export const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

/**
 * What every registry read is sent with: a client that prefixes a path with the registry's address, gives each try 30
 * seconds for its answer, and tries a read again while the registry cannot answer now (a server error, 429, a timeout,
 * the network), on the transient pauses and honouring `Retry-After`.
 */
export interface RegistryConnection {
  readonly httpClient: HttpClient.HttpClient;
}

/**
 * The connection to the registry at an address over an HTTP client.
 */
export const registryConnection = (httpClient: HttpClient.HttpClient, registry: string): RegistryConnection => {
  return {
    httpClient: httpClient.pipe(
      HttpClient.mapRequest(HttpClientRequest.prependUrl(registry)),
      HttpClient.timeout(REQUEST_TIMEOUT),
      withResponsesFailed(HttpClient.isTransientResponse),
      HttpClient.retryTransient({
        retryOn: 'errors-only',
        schedule: HTTP_PAUSES,
        times: TRANSIENT_TRIES - 1,
      }),
    ),
  };
};

/**
 * A package's document on the registry (its packument), of which release-kit reads each published version's commit and
 * its tarball's `shasum`.
 */
const PackumentSchema = Schema.Struct({
  versions: Schema.Record(
    Schema.String,
    Schema.Struct({
      dist: Schema.optionalKey(
        Schema.Struct({
          shasum: Schema.optionalKey(Schema.NonEmptyString),
        }),
      ),
      gitHead: Schema.optionalKey(Schema.NonEmptyString),
    }),
  ),
});

/**
 * A package's document.
 */
export type Packument = typeof PackumentSchema.Type;

/**
 * A package's dist-tags: each tag with the version it points at.
 */
const DistTagsSchema = Schema.Record(Schema.String, Schema.NonEmptyString);

/**
 * Reads a packument.
 */
const decodePackument = HttpClientResponse.schemaBodyJson(PackumentSchema);

/**
 * Reads a package's dist-tags.
 */
const decodeDistTags = HttpClientResponse.schemaBodyJson(DistTagsSchema);

/**
 * A package name as one path segment of the registry, a scoped name's `/` escaped (`@acme%2fwidgets`).
 */
const escapedName = (name: string) => {
  return pipe(name, String.replace('/', '%2f'));
};

/**
 * A document of the registry to read: its path, what release-kit was doing, and how its body is read.
 */
interface RegistryDocument<Value> {
  readonly decode: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, ReadFailure>;
  readonly doing: string;
  readonly path: string;
}

/**
 * Why a body could not be read.
 */
interface ReadFailure {
  readonly message: string;
}

/**
 * The failure of a registry answer that could not be read.
 */
const unreadable = (doing: string) => {
  return (error: ReadFailure) => {
    return NpmCommandFailed.make({
      fix: 'Rerun the job; should the registry keep answering so, report it to release-kit with this message.',
      message: `The registry's answer could not be read, ${doing}: ${error.message}`,
    });
  };
};

/**
 * The failure of a registry that cannot answer now.
 */
const unavailable = (message: string) => {
  return () => {
    return Effect.fail(
      NpmUnavailable.make({
        message,
      }),
    );
  };
};

/**
 * Reads the registry's answer to a document: none for 404 (no such package), the decoded body for a success, a
 * registry that cannot answer now for a server error or 429, a failure for any other answer.
 */
const registryAnswer = <Value>(document: RegistryDocument<Value>) => {
  return (response: HttpClientResponse.HttpClientResponse) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': (found) => {
        return document.decode(found).pipe(Effect.mapError(unreadable(document.doing)), Effect.asSome);
      },
      '5xx': unavailable(`The registry answered ${response.status}, ${document.doing}.`),
      404: Function.constant(Effect.succeedNone),
      429: unavailable(`The registry answered 429, ${document.doing}.`),
      orElse: () => {
        return Effect.fail(
          NpmCommandFailed.make({
            fix: 'Check that `npm_config_registry` names a registry release-kit may read, then rerun the job.',
            message: `The registry answered ${response.status}, ${document.doing}.`,
            status: response.status,
          }),
        );
      },
    });
  };
};

/**
 * Sends a read of a document and reads its answer within 30 seconds; a registry that did not answer, or did not finish
 * its answer, cannot answer now.
 */
const sendAndRead = Effect.fnUntraced(function* <Value>(connection: RegistryConnection, document: RegistryDocument<Value>) {
  const request = HttpClientRequest.get(document.path).pipe(HttpClientRequest.acceptJson);

  const response = yield* connection.httpClient.execute(request).pipe(
    answerOfStatusFailure,
    Effect.mapError((error) => {
      return NpmUnavailable.make({
        message: `The registry could not be reached (${error.reason._tag}), ${document.doing}.`,
      });
    }),
  );

  return yield* registryAnswer(document)(response).pipe(
    Effect.timeoutOrElse({
      duration: REQUEST_TIMEOUT,
      orElse: () => {
        return Effect.fail(
          NpmUnavailable.make({
            message: `The registry did not finish its answer within ${Duration.toSeconds(REQUEST_TIMEOUT)} seconds, ${document.doing}.`,
          }),
        );
      },
    }),
  );
});

/**
 * Reads a document of the registry, the connection retrying a registry that cannot answer now; one that still cannot
 * fails with the rerun.
 */
const registryRead = <Value>(connection: RegistryConnection, document: RegistryDocument<Value>) => {
  return sendAndRead(connection, document).pipe(
    Effect.catchIf(Schema.is(NpmUnavailable), (failure) => {
      return Effect.fail(
        NpmCommandFailed.make({
          fix: 'Rerun the job once the registry answers again.',
          message: `${pipe(failure.message, String.replace(/\.$/u, ''))}; the registry still did not answer after up to ${TRANSIENT_TRIES} tries.`,
        }),
      );
    }),
  );
};

/**
 * A package's document on the registry, none where the registry has no such package.
 */
export const packumentOf = (connection: RegistryConnection, name: string) => {
  return registryRead(connection, {
    decode: decodePackument,
    doing: `reading ${name} from the registry`,
    path: `/${escapedName(name)}`,
  });
};

/**
 * Whether a failed read is the registry's 401.
 */
const isUnauthorized = (failure: NpmCommandFailed) => {
  return failure.status === 401;
};

/**
 * A package's dist-tags, none where the registry has no such package. npmjs.org answers an anonymous read of the
 * dist-tags of a scoped package it does not know with 401 rather than 404, so a 401 reads as none where the package's
 * document answers 404, and stays the failure where the package is there (a private package, a registry wanting a
 * token); a read of the document that fails itself fails with its own failure.
 */
export const distTagsOf = (connection: RegistryConnection) => {
  return (name: string) => {
    const document: RegistryDocument<typeof DistTagsSchema.Type> = {
      decode: decodeDistTags,
      doing: `reading the dist-tags of ${name}`,
      path: `/-/package/${escapedName(name)}/dist-tags`,
    };

    return registryRead(connection, document).pipe(
      Effect.catchIf(isUnauthorized, (refused) => {
        return Effect.flatMap(packumentOf(connection, name), (packument) => {
          if (Option.isSome(packument)) {
            return Effect.fail(refused);
          }

          return Effect.succeedNone;
        });
      }),
      Effect.map((tags) => {
        return Option.getOrElse(tags, Record.empty<string, string>);
      }),
    );
  };
};

/**
 * Every version of a package the registry has published, none for a package it does not know.
 */
export const publishedOf = (connection: RegistryConnection) => {
  return (name: string) => {
    return Effect.map(packumentOf(connection, name), (packument) => {
      return Option.match(packument, {
        onNone: Array.empty<string>,
        onSome: (document) => {
          return Record.keys(document.versions);
        },
      });
    });
  };
};
