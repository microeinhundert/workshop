import { Array, Effect, Function, Option, pipe, Record, Schema, String } from 'effect';
import { type HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { retryingNpm } from '#src/shared/api/npm-cli.ts';
import { NpmCommandFailed, NpmUnavailable } from '#src/shared/model/npm-failures.ts';

/**
 * The registry release-kit reads unless `npm_config_registry` names another.
 */
export const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

/**
 * What every registry read needs: the HTTP client and the registry's address.
 */
export interface RegistryConnection {
  readonly httpClient: HttpClient.HttpClient;
  readonly registry: string;
}

/**
 * A package's document on the registry (its packument), of which release-kit reads each published version's commit.
 */
const PackumentSchema = Schema.Struct({
  versions: Schema.Record(
    Schema.String,
    Schema.Struct({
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
          }),
        );
      },
    });
  };
};

/**
 * Reads a document of the registry, retrying a registry that cannot answer now.
 */
const registryRead = <Value>(connection: RegistryConnection, document: RegistryDocument<Value>) => {
  const request = HttpClientRequest.get(`${connection.registry}/${document.path}`).pipe(HttpClientRequest.acceptJson);

  const response = Effect.mapError(connection.httpClient.execute(request), (error) => {
    return NpmUnavailable.make({
      message: `The registry could not be reached (${error.reason._tag}), ${document.doing}.`,
    });
  });

  return retryingNpm(Effect.flatMap(response, registryAnswer(document)));
};

/**
 * A package's document on the registry, none where the registry has no such package.
 */
export const packumentOf = (connection: RegistryConnection, name: string) => {
  return registryRead(connection, {
    decode: decodePackument,
    doing: `reading ${name} from the registry`,
    path: escapedName(name),
  });
};

/**
 * A package's dist-tags, none where the registry has no such package.
 */
export const distTagsOf = (connection: RegistryConnection) => {
  return (name: string) => {
    const document: RegistryDocument<typeof DistTagsSchema.Type> = {
      decode: decodeDistTags,
      doing: `reading the dist-tags of ${name}`,
      path: `-/package/${escapedName(name)}/dist-tags`,
    };

    return Effect.map(registryRead(connection, document), (tags) => {
      return Option.getOrElse(tags, Record.empty<string, string>);
    });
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
