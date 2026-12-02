import type { FetchStub } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Effect, Function, Option, pipe, Stream, String } from 'effect';

import type { SnapshotFile } from '#src/features/snapshots/model/snapshot-files.ts';
import { fileSourceOver } from '#tests/helpers/snapshot-file-source.ts';

/**
 * The Commons original the snapshot file tests download.
 */
export const ORIGINAL_URL = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg';

/**
 * The Commons preview the smaller variant downloads.
 */
export const PREVIEW_URL = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/1600px-Photo_1.jpg';

/**
 * A response that redirects to the given location.
 */
export const redirectTo = (location: string) => {
  return new Response(null, {
    headers: {
      location,
    },
    status: 302,
  });
};

/**
 * A JPEG response of the given bytes, with the `Content-Length` a server sends.
 */
export const jpeg = (bytes: Uint8Array<ArrayBuffer>) => {
  return new Response(bytes, {
    headers: {
      'content-length': `${bytes.byteLength}`,
      'content-type': 'image/jpeg',
    },
  });
};

/**
 * A JPEG response of the given bytes that declares no length, as a server that streams the file does.
 */
export const streamedJpeg = (bytes: Uint8Array<ArrayBuffer>) => {
  return new Response(bytes, {
    headers: {
      'content-type': 'image/jpeg',
    },
  });
};

/**
 * Fetches the original at the given address through the given `fetch` stub.
 */
export const fetchOriginal = Effect.fnUntraced(function* (fetch: FetchStub, url: string = ORIGINAL_URL) {
  const source = yield* fileSourceOver(fetch.run);

  return yield* source.download({
    url,
    variant: 'original',
  });
});

/**
 * The bytes of a downloaded file, read from its stream to the end.
 */
export const bytesOf = (file: SnapshotFile) => {
  return Stream.mkUint8Array(file.body);
};

/**
 * Runs a download with the given settings, as the request's `ConfigProvider` holds them.
 */
export const withSettings = (settings: { readonly [key: string]: string }) => {
  return Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(settings));
};

/**
 * The `User-Agent` and `Api-User-Agent` of the first request the fetch stub got whose URL starts with the prefix; none
 * when it got no such request.
 */
export const requestHeaders = (fetch: FetchStub, prefix: string) => {
  const sent = Array.findFirst(recordedCalls(fetch), ([input]) => {
    return pipe(new Request(input).url, String.startsWith(prefix));
  });

  return Option.match(sent, {
    onNone: Function.constant([]),
    onSome: ([input, init]) => {
      const headers = new Request(input, init).headers;

      return [headers.get('user-agent'), headers.get('api-user-agent')];
    },
  });
};
