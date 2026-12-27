import { createHash } from 'node:crypto';

import { Duration, Effect, FileSystem, Ref, Stream, String } from 'effect';
import { HttpClient, type HttpClientError, type HttpClientResponse } from 'effect/http';

import { PluginArchiveRefused, PluginUnreachable } from '#src/features/plugin/model/plugin-failures.ts';
import { type PluginPin, pluginTitle } from '#src/features/plugin/model/plugin-pin.ts';

/**
 * How long the source may take to answer, or to send the next piece, before it counts as gone.
 */
const PATIENCE = Duration.seconds(30);

/**
 * How often the source may send the request on, as GitHub does to where it keeps the files of a release.
 */
const MOST_REDIRECTS = 5;

/**
 * The failure of a plugin's source, with the reason.
 */
const unreachable = (pin: PluginPin, reason: string) => {
  return PluginUnreachable.make({
    message: `Could not fetch ${pluginTitle(pin)} from ${pin.address}: ${reason}.`,
  });
};

/**
 * The failure of a source that has not been heard of for {@link PATIENCE}.
 */
const silent = (pin: PluginPin) => {
  return Effect.fail(unreachable(pin, `it was silent for ${Duration.format(PATIENCE)}`));
};

/**
 * Turns what went wrong with a request into the failure a person reads.
 */
const failedFor = (pin: PluginPin) => {
  return ({ message }: HttpClientError.HttpClientError) => {
    return unreachable(pin, message);
  };
};

/**
 * A client that asks over https alone, wherever the source sends it on to, and takes an error for a failure.
 */
const secureClient = Effect.fnUntraced(function* (pin: PluginPin) {
  const httpClient = yield* HttpClient.HttpClient;

  return httpClient.pipe(
    HttpClient.transform((response, { url }): Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError | PluginUnreachable> => {
      if (String.startsWith(url, 'https://')) {
        return response;
      }

      return Effect.fail(unreachable(pin, `it leads to ${url}, which is not https`));
    }),
    HttpClient.followRedirects(MOST_REDIRECTS),
    HttpClient.filterStatusOk,
  );
});

/**
 * The bytes of a plugin's archive as its source sends them.
 */
const sentBytes = Effect.fnUntraced(function* (pin: PluginPin) {
  const client = yield* secureClient(pin);

  const response = yield* client.get(pin.address).pipe(
    Effect.catchTag('HttpClientError', (error) => {
      return Effect.fail(failedFor(pin)(error));
    }),
    Effect.timeoutOrElse({
      duration: PATIENCE,
      orElse: () => {
        return silent(pin);
      },
    }),
  );

  return response.stream.pipe(
    Stream.mapError(failedFor(pin)),
    Stream.timeoutOrElse({
      duration: PATIENCE,
      orElse: () => {
        return Stream.fromEffect(silent(pin));
      },
    }),
  );
});

/**
 * Writes what the source sends into a file: how many bytes came, and their SHA-256, taken piece by piece, since
 * Effect's own `Digest` holds all of its input at once. It stops where more comes than the pinned archive has bytes.
 */
const receive = Effect.fnUntraced(function* (pin: PluginPin, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const bytes = yield* sentBytes(pin);
  const hash = createHash('sha256');
  const received = yield* Ref.make(0);

  const target = yield* fileSystem.open(file, {
    flag: 'w',
  });

  yield* Stream.runForEach(
    bytes,
    Effect.fnUntraced(function* (piece) {
      const total = yield* Ref.updateAndGet(received, (before) => {
        return before + piece.length;
      });

      if (total > pin.size) {
        return yield* PluginArchiveRefused.make({
          message: `${pin.address} sends more than its ${pin.size} bytes, so it is another file than the one pinned.`,
        });
      }

      hash.update(piece);
      yield* target.writeAll(piece);
    }),
  );

  return {
    arrived: yield* Ref.get(received),
    digest: hash.digest('hex'),
  };
}, Effect.scoped);

/**
 * Downloads a plugin's archive into a file and holds it to its size and its hash. Fails with `PluginUnreachable` where
 * the source does not send it, and with `PluginArchiveRefused` where it is not the pinned one.
 */
export const downloadArchive = Effect.fn('downloadArchive')(function* (pin: PluginPin, file: string) {
  const { address, sha256, size } = pin;
  const { arrived, digest } = yield* receive(pin, file);

  if (arrived < size) {
    return yield* PluginArchiveRefused.make({
      message: `${address} ended after ${arrived} of ${size} bytes: run the command again.`,
    });
  }

  if (digest !== sha256) {
    return yield* PluginArchiveRefused.make({
      message: `${address} is another file than the one pinned: its SHA-256 is ${digest}, not ${sha256}.`,
    });
  }
});
