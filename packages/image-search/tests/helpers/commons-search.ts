import { type FetchStub, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { ConfigProvider, Effect, Option } from 'effect';
import { HttpClient } from 'effect/http';

import { CommonsProvider } from '#src/features/commons/api/commons-provider.ts';
import type { ProviderContinuation } from '#src/shared/model/snapshot-provider.ts';
import { answer, commonsFixture } from '#tests/helpers/commons-fixtures.ts';

/**
 * The user agent the tests configure.
 */
export const USER_AGENT = 'StudioTests/1.0 (test fixture)';

/**
 * The settings of a deployment that identifies itself to Wikimedia.
 */
export const CONFIGURED = ConfigProvider.fromUnknown({
  WIKIMEDIA_USER_AGENT: USER_AGENT,
});

/**
 * Searches Commons for the first page of `Biergarten` through a scripted `fetch`, under the given settings.
 */
export const searchThrough = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider, continuation: Option.Option<ProviderContinuation> = Option.none()) {
  const client = yield* stubClient(fetch.run);
  const provider = yield* CommonsProvider.make.pipe(Effect.provideService(HttpClient.HttpClient, client));

  return yield* provider
    .search({
      continuation,
      query: 'Biergarten',
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));
});

/**
 * A `fetch` that answers with the captured Biergarten search, rewritten by `edit`.
 */
export const biergartenFetch = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const text = yield* commonsFixture('biergarten-search');

  return scriptedFetch(answer(edit(text), 200));
});
