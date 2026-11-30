import { bodyText, type FetchStub, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Effect, FileSystem, Function, Option, Path, Predicate, Result, Schema } from 'effect';
import { HttpClient, Url, UrlParams } from 'effect/http';

import { FlickrProvider } from '#src/features/flickr/api/flickr-provider.ts';
import type { ProviderContinuation } from '#src/shared/model/snapshot-provider.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';

/**
 * The folder of the answers shaped like the Flickr API's, relative to this file, so no working directory matters.
 */
const FIXTURES = '../features/flickr/fixtures';

/**
 * The key of the settings the tests give: never to appear in an address, a message or a cause.
 */
export const TEST_KEY = 'flickr-test-key-4f9c2e';

/**
 * The settings of a deployment that set the key and confirmed its permitted use: the adapter is on.
 */
export const FLICKR_ON = ConfigProvider.fromUnknown({
  FLICKR_API_KEY: TEST_KEY,
  FLICKR_KEY_USE_CONFIRMED: 'true',
});

/**
 * The settings of a deployment that set no key.
 */
export const NO_KEY = ConfigProvider.fromUnknown({
  FLICKR_KEY_USE_CONFIRMED: 'true',
});

/**
 * The settings of a deployment that set the key and left the operator's confirmation out.
 */
export const UNCONFIRMED = ConfigProvider.fromUnknown({
  FLICKR_API_KEY: TEST_KEY,
});

/**
 * The settings of a deployment whose confirmation says anything but `true`.
 */
export const REFUSED = ConfigProvider.fromUnknown({
  FLICKR_API_KEY: TEST_KEY,
  FLICKR_KEY_USE_CONFIRMED: 'false',
});

/**
 * Encodes any value as JSON text, to look for what it must never hold.
 */
export const jsonText = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * The text of an answer shaped like the Flickr API's, by its name.
 */
export const flickrFixture = (name: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return Path.Path.use((path) => {
      return fileSystem.readFileString(path.resolve(import.meta.dirname, FIXTURES, `${name}.json`));
    });
  });
};

/**
 * The answers of Flickr's failure object (status 200 with `stat: fail`), by what they say. The message of a refused key
 * quotes the key, as Flickr's may.
 */
export const FLICKR_FAILURES = {
  invalidKey: '{"code":100,"message":"Invalid API Key (flickr-test-key-4f9c2e)","stat":"fail"}',
  loginFailed: '{"code":98,"message":"Login failed (flickr-test-key-4f9c2e)","stat":"fail"}',
  notLoggedIn: '{"code":99,"message":"User not logged in (flickr-test-key-4f9c2e)","stat":"fail"}',
  permissionDenied: '{"code":2,"message":"Permission denied","stat":"fail"}',
  photoNotFound: '{"code":1,"message":"Photo not found","stat":"fail"}',
  serviceUnavailable: '{"code":105,"message":"Service currently unavailable","stat":"fail"}',
  unknownMethod: '{"code":112,"message":"Method not found","stat":"fail"}',
};

/**
 * What one request carried: its address and its form parameters.
 */
export interface SentRequest {
  readonly parameters: {
    readonly [Name in string]?: readonly string[] | string;
  };
  readonly url: string;
}

/**
 * The form parameters of a request body: the body read as the query of an address.
 */
const parametersOf = (body: BodyInit | null | undefined) => {
  const text = bodyText(body);

  return Result.match(Url.fromString(`https://form.invalid/?${Predicate.isString(text) ? text : ''}`), {
    onFailure: Function.constant({}),
    onSuccess: (url) => {
      return UrlParams.toRecord(UrlParams.fromInput(url.searchParams));
    },
  });
};

/**
 * What a call of `fetch` carried.
 */
const sentOf = (input: Parameters<typeof globalThis.fetch>[0], init: RequestInit | undefined): SentRequest => {
  return {
    parameters: parametersOf(init?.body),
    url: new Request(input).url,
  };
};

/**
 * The requests a scripted `fetch` got, with their form parameters decoded.
 */
export const sentRequests = (fetch: FetchStub): readonly SentRequest[] => {
  return Array.map(recordedCalls(fetch), ([input, init]) => {
    return sentOf(input, init);
  });
};

/**
 * The requests of one Flickr method.
 */
export const sentTo = (fetch: FetchStub, method: string) => {
  return Array.filter(sentRequests(fetch), (request) => {
    return request.parameters.method === method;
  });
};

/**
 * The Flickr methods the adapter calls, with the answer each is given.
 */
export type FlickrMethodAnswers = {
  readonly [Method in string]?: string;
};

/**
 * A `fetch` that answers each Flickr method with its answer, by the `method` its form names; a method with none is
 * answered as an unknown method.
 */
export const flickrFetch = (answers: FlickrMethodAnswers) => {
  return scriptedFetch((input, init) => {
    const { method } = sentOf(input, init).parameters;

    return answer(Predicate.isString(method) ? (answers[method] ?? FLICKR_FAILURES.unknownMethod) : FLICKR_FAILURES.unknownMethod, 200)();
  });
};

/**
 * The captured answers of every method the adapter calls, by method name.
 */
export const flickrAnswers = Effect.fnUntraced(function* () {
  return {
    'flickr.photos.getExif': yield* flickrFixture('exif'),
    'flickr.photos.getInfo': yield* flickrFixture('info'),
    'flickr.photos.getSizes': yield* flickrFixture('sizes'),
    'flickr.photos.licenses.getInfo': yield* flickrFixture('licences'),
    'flickr.photos.search': yield* flickrFixture('search'),
  };
});

/**
 * The Flickr provider on a scripted `fetch`.
 */
export const flickrProviderOn = Effect.fnUntraced(function* (fetch: FetchStub) {
  const client = yield* stubClient(fetch.run);

  return yield* FlickrProvider.make.pipe(Effect.provideService(HttpClient.HttpClient, client));
});

/**
 * Searches Flickr for the first page of `Germany` through a scripted `fetch`, under the given settings.
 */
export const flickrSearchThrough = Effect.fnUntraced(function* (fetch: FetchStub, settings: ConfigProvider.ConfigProvider, continuation: Option.Option<ProviderContinuation> = Option.none()) {
  const provider = yield* flickrProviderOn(fetch);

  return yield* provider
    .search({
      continuation,
      query: 'Germany',
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, settings));
});
