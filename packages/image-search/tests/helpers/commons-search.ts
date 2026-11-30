import { type FetchStub, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { Array, ConfigProvider, Effect, Option } from 'effect';
import { HttpClient } from 'effect/http';

import { CommonsProvider } from '#src/features/commons/api/commons-provider.ts';
import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';
import { type SnapshotId, SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import type { ProviderContinuation, ProviderSearch } from '#src/shared/model/snapshot-provider.ts';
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
 * Runs one search against Commons through a scripted `fetch`, under the given settings.
 */
const searchAs = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider, search: ProviderSearch) {
  const client = yield* stubClient(fetch.run);
  const provider = yield* CommonsProvider.make.pipe(Effect.provideService(HttpClient.HttpClient, client));

  return yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));
});

/**
 * Searches Commons for the first page of `Biergarten` through a scripted `fetch`, under the given settings.
 */
export const searchThrough = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider, continuation: Option.Option<ProviderContinuation> = Option.none()) {
  return yield* searchAs(fetch, settings, {
    area: Option.none(),
    continuation,
    query: 'Biergarten',
  });
});

/**
 * Searches Commons for the first page of a box, as the filters of a shortcut ask, through a scripted `fetch`.
 */
export const searchAreaThrough = Effect.fnUntraced(function* (fetch: FetchStub, area: GeoBox) {
  return yield* searchAs(fetch, CONFIGURED, {
    area: Option.some(area),
    continuation: Option.none(),
    query: 'Biergarten',
  });
});

/**
 * Asks Commons for the detail of one snapshot through a scripted `fetch`, under the given settings.
 */
export const detailThrough = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider, id: SnapshotId = SnapshotIdSchema.make('commons:1')) {
  const client = yield* stubClient(fetch.run);
  const provider = yield* CommonsProvider.make.pipe(Effect.provideService(HttpClient.HttpClient, client));

  return yield* provider.detail(id).pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));
});

/**
 * A `fetch` that answers with the captured file detail, rewritten by `edit`.
 */
export const detailFetch = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const text = yield* commonsFixture('detail-file');

  return scriptedFetch(answer(edit(text), 200));
});

/**
 * Asks Commons for the detail of the captured file through a scripted `fetch` answering it rewritten by `edit`.
 */
export const capturedDetail = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const fetch = yield* detailFetch(edit);

  return yield* detailThrough(fetch, CONFIGURED);
});

/**
 * A `fetch` that answers with the captured Biergarten search, rewritten by `edit`.
 */
export const biergartenFetch = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const text = yield* commonsFixture('biergarten-search');

  return scriptedFetch(answer(edit(text), 200));
});

/**
 * Searches Commons through a scripted `fetch` answering the Biergarten search rewritten by `edit`, and gives the
 * first snapshot it found.
 */
export const firstBiergartenSnapshot = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const fetch = yield* biergartenFetch(edit);
  const page = yield* searchThrough(fetch, CONFIGURED);

  return yield* Effect.fromOption(Array.head(page.candidates));
});

/**
 * Searches Commons through a scripted `fetch` answering the camera-dated fixture rewritten by `edit`, and gives the
 * first snapshot it found.
 */
export const firstDatedSnapshot = Effect.fnUntraced(function* (edit: (text: string) => string) {
  const text = yield* commonsFixture('camera-dated-search');
  const page = yield* searchThrough(scriptedFetch(answer(edit(text), 200)), CONFIGURED);

  return yield* Effect.fromOption(Array.head(page.candidates));
});
