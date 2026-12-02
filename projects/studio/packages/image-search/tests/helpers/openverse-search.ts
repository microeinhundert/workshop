import { type FetchStub, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { Array, ConfigProvider, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';
import { HttpClient } from 'effect/http';

import { OpenverseProvider } from '#src/features/openverse/api/openverse-provider.ts';
import type { ProviderContinuation } from '#src/shared/model/snapshot-provider.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';

/**
 * The folder of the trimmed answers captured from the Openverse API, relative to this file, so no working directory
 * matters.
 */
const FIXTURES = '../features/openverse/fixtures';

/**
 * The text of a trimmed answer the Openverse API gave, by its name.
 */
export const openverseFixture = (name: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return Path.Path.use((path) => {
      return fileSystem.readFileString(path.resolve(import.meta.dirname, FIXTURES, `${name}.json`));
    });
  });
};

/**
 * The settings of a deployment that registered no Openverse client: it searches anonymously.
 */
export const ANONYMOUS = ConfigProvider.fromUnknown({});

/**
 * The settings of a deployment with a registered Openverse client.
 */
export const REGISTERED = ConfigProvider.fromUnknown({
  OPENVERSE_CLIENT_ID: 'client-id',
  OPENVERSE_CLIENT_SECRET: 'client-secret',
});

/**
 * The settings of a deployment that set only one of the two credentials of an Openverse client.
 */
export const PARTIAL = ConfigProvider.fromUnknown({
  OPENVERSE_CLIENT_ID: 'client-id',
});

/**
 * The Openverse provider on a scripted `fetch`.
 */
export const openverseProviderOn = Effect.fnUntraced(function* (fetch: FetchStub) {
  const client = yield* stubClient(fetch.run);

  return yield* OpenverseProvider.make.pipe(Effect.provideService(HttpClient.HttpClient, client));
});

/**
 * Searches Openverse for the first page of `Germany` through a scripted `fetch`, under the given settings.
 */
export const openverseSearchThrough = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider, continuation: Option.Option<ProviderContinuation> = Option.none()) {
  const provider = yield* openverseProviderOn(fetch);

  return yield* provider
    .search({
      continuation,
      query: 'Germany',
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));
});

/**
 * A `fetch` that answers with the captured Germany search, rewritten by `edit`.
 */
export const germanyFetch = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const text = yield* openverseFixture('germany-search');

  return scriptedFetch(answer(edit(text), 200));
});

/**
 * Searches Openverse anonymously through a scripted `fetch` answering the Germany search rewritten by `edit`, and gives
 * the page.
 */
export const germanyPage = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const fetch = yield* germanyFetch(edit);

  return yield* openverseSearchThrough(fetch, ANONYMOUS);
});

/**
 * The ids of a page's candidates.
 */
export const candidateIds = (page: {
  readonly candidates: readonly {
    readonly id: string;
  }[];
}) => {
  return Array.map(page.candidates, (snapshot) => {
    return snapshot.id;
  });
};

/**
 * A `fetch` of a registered client: it answers the token request with the captured token and any other with the captured
 * Germany search, rewritten by `edit`.
 */
export const registeredFetch = Effect.fnUntraced(function* (edit: (text: string) => string = Function.identity) {
  const token = yield* openverseFixture('token');
  const captured = yield* openverseFixture('germany-search');
  const search = edit(captured);

  return scriptedFetch((input) => {
    if (pipe(new Request(input).url, String.includes('auth_tokens'))) {
      return answer(token, 200)();
    }

    return answer(search, 200)();
  });
});
