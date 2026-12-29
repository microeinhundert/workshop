import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { fileSha256 } from '@microeinhundert/updates/signing';
import { Duration, Effect, FileSystem, Option, Stream, String } from 'effect';
import { HttpClient, type HttpClientError, type HttpClientResponse } from 'effect/http';

import { VoiceNotFetched } from '#src/features/announcement/model/voice-download-failures.ts';
import type { DownloadedFile } from '#src/features/announcement/model/voice-files.ts';

/**
 * How long a source may stay silent before it counts as gone.
 */
const PATIENCE = Duration.seconds(30);

/**
 * How often a source may send a request on, as Hugging Face does to where it keeps large files.
 */
const MOST_REDIRECTS = 5;

/**
 * The failure of a source, with the reason.
 */
const notFetched = ({ address }: DownloadedFile, reason: string) => {
  return VoiceNotFetched.make({
    message: `Could not fetch ${address}: ${reason}.`,
  });
};

/**
 * The failure of a source that has not been heard of for {@link PATIENCE}.
 */
const silent = (file: DownloadedFile) => {
  return Effect.fail(notFetched(file, `it was silent for ${Duration.format(PATIENCE)}`));
};

/**
 * Turns what went wrong with a request into the failure a person reads.
 */
const failedFor = (file: DownloadedFile) => {
  return ({ message }: HttpClientError.HttpClientError) => {
    return notFetched(file, message);
  };
};

/**
 * A client that asks over https alone, wherever the source sends it on to, and takes an error for a failure.
 */
const secureClient = Effect.fnUntraced(function* (file: DownloadedFile) {
  const httpClient = yield* HttpClient.HttpClient;

  return httpClient.pipe(
    HttpClient.transform((response, { url }): Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError | VoiceNotFetched> => {
      if (String.startsWith(url, 'https://')) {
        return response;
      }

      return Effect.fail(notFetched(file, 'it leads to an address that is not https'));
    }),
    HttpClient.followRedirects(MOST_REDIRECTS),
    HttpClient.filterStatusOk,
  );
});

/**
 * The bytes of a file as its source sends them.
 */
const sentBytes = Effect.fnUntraced(function* (file: DownloadedFile) {
  const client = yield* secureClient(file);

  const response = yield* client.get(file.address).pipe(
    Effect.catchTag('HttpClientError', (error) => {
      return Effect.fail(failedFor(file)(error));
    }),
    Effect.timeoutOrElse({
      duration: PATIENCE,
      orElse: () => {
        return silent(file);
      },
    }),
  );

  return response.stream.pipe(
    Stream.mapError(failedFor(file)),
    Stream.timeoutOrElse({
      duration: PATIENCE,
      orElse: () => {
        return Stream.fromEffect(silent(file));
      },
    }),
  );
});

/**
 * Whether a file is there and is the pinned one.
 */
export const isPinned = Effect.fn('isPinned')(function* (target: string, { sha256 }: DownloadedFile) {
  const digest = yield* absentWhenMissing(fileSha256(target));

  return Option.contains(digest, sha256);
});

/**
 * Downloads a file. It takes its place only once it is known to be the pinned one, and nothing is left of another or of
 * a download that broke off.
 */
export const downloadPinned = Effect.fn('downloadPinned')(function* (target: string, file: DownloadedFile) {
  const fileSystem = yield* FileSystem.FileSystem;
  const arriving = `${target}.arriving`;
  const bytes = yield* sentBytes(file);

  yield* Effect.addFinalizer(() => {
    return Effect.orDie(
      fileSystem.remove(arriving, {
        force: true,
      }),
    );
  });
  yield* Stream.run(bytes, fileSystem.sink(arriving));

  if (yield* isPinned(arriving, file)) {
    return yield* fileSystem.rename(arriving, target);
  }

  return yield* notFetched(file, `what it sends is not the pinned file, whose SHA-256 is ${file.sha256}`);
}, Effect.scoped);
