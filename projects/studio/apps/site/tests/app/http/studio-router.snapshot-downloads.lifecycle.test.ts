import { assert, describe, it } from '@effect/vitest';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Duration, Effect, Option, pipe, String } from 'effect';

import { clientConnection } from '#tests/helpers/client-disconnect.ts';
import { endlessJpeg, FREE_FILE, jpegOf, ORIGINAL_PATH, serveCommons, snapshotStudio } from '#tests/helpers/commons-serving.ts';
import { settlesWithin } from '#tests/helpers/request-end.ts';
import { originalBytes } from '#tests/helpers/snapshot-file-source.ts';
import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Whether the request the Worker sent to the Commons upload host was aborted: the signal it carried, none when it sent
 * no such request.
 */
const uploadAborted = (fixture: Studio) => {
  const sent = Array.findFirst(recordedCalls(fixture.fetch), ([input]) => {
    return pipe(new Request(input).url, String.startsWith('https://upload.wikimedia.org/'));
  });

  return Option.flatMap(sent, ([, init]) => {
    return Option.map(Option.fromNullishOr(init?.signal), (signal) => {
      return signal.aborted;
    });
  });
};

/**
 * How long a test waits for the Worker to report that a request ended.
 */
const WINDOW = Duration.seconds(1);

/**
 * The cases run on the live clock, since the wait for a request to end (`settlesWithin`) elapses on it.
 */
describe('Snapshot download lifecycle through the router', () => {
  it.live('closes the request, and the provider fetch with it, on a HEAD whose body is never started', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotStudio;
      yield* serveCommons(fixture.fetch, FREE_FILE, jpegOf(originalBytes(1000)));

      const response = yield* fixture.request(ORIGINAL_PATH, {
        method: 'HEAD',
      });

      const ended = yield* settlesWithin(fixture, WINDOW);

      assert.deepStrictEqual([response.status, response.headers.get('content-disposition'), ended, uploadAborted(fixture)], [200, 'attachment; filename="street-in-munich.jpg"', true, Option.some(true)]);
    });
  });

  it.live('closes the request once a GET body has been read to its end, and reports its length', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotStudio;
      yield* serveCommons(fixture.fetch, FREE_FILE, jpegOf(originalBytes(1000)));

      const response = yield* fixture.get(ORIGINAL_PATH);
      yield* Effect.promise(() => {
        return response.arrayBuffer();
      });

      const ended = yield* settlesWithin(fixture, WINDOW);

      assert.deepStrictEqual([response.headers.get('content-length'), ended, uploadAborted(fixture)], ['1000', true, Option.some(true)]);
    });
  });

  it.live('reports no length for a provider answer with a content coding, whose declared length counts coded bytes', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotStudio;

      yield* serveCommons(fixture.fetch, FREE_FILE, () => {
        return new Response(originalBytes(1000), {
          headers: {
            'content-encoding': 'gzip',
            'content-length': '412',
            'content-type': 'image/jpeg',
          },
        });
      });

      const response = yield* fixture.get(ORIGINAL_PATH);
      yield* Effect.promise(() => {
        return response.arrayBuffer();
      });

      const ended = yield* settlesWithin(fixture, WINDOW);

      assert.deepStrictEqual([response.status, response.headers.get('content-length'), ended], [200, null, true]);
    });
  });

  it.live('aborts the provider fetch and closes the request when the client drops a GET in the middle of the body', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotStudio;
      const client = clientConnection();
      yield* serveCommons(fixture.fetch, FREE_FILE, endlessJpeg(originalBytes(4096)));

      const response = yield* fixture.get(ORIGINAL_PATH, {
        signal: client.signal,
      });

      const reader = response.body?.getReader();

      yield* Effect.promise(() => {
        return reader?.read() ?? Promise.resolve(undefined);
      });
      client.disconnect();

      const ended = yield* settlesWithin(fixture, WINDOW);

      assert.deepStrictEqual([ended, uploadAborted(fixture)], [true, Option.some(true)]);
    });
  });
});
