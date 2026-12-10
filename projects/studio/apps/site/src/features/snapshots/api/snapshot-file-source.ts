import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { fileMediaTypeOf, type SnapshotFileMediaType } from '@microeinhundert/studio-image-search/shared/model/snapshot-file-format.ts';
import { Duration, Effect, flow, Layer, Option, pipe, Predicate, Result, type Scope, Stream } from 'effect';
import { HttpClient, HttpClientError } from 'effect/http';

import { identifiedRequest } from '#src/features/snapshots/api/snapshot-file-identity.ts';
import { SNAPSHOT_FILE_LIMIT } from '#src/features/snapshots/api/snapshot-file-limit.ts';
import { readSnapshotFile } from '#src/features/snapshots/api/snapshot-file-read.ts';
import { redirectsFor } from '#src/features/snapshots/api/snapshot-file-redirects.ts';
import { fileHttpFailure, fileNotDelivered, mediaTypeRefused, type SnapshotFileFailure } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import { SnapshotFiles, type SnapshotFilesPort } from '#src/features/snapshots/model/snapshot-files.ts';
import { checkDownload, streamDownload } from '#src/shared/api/bounded-download.ts';
import { isRedirectStatus, isSuccessfulStatus } from '#src/shared/api/http-status.ts';
import { outboundClient } from '#src/shared/api/outbound-http-client.ts';
import { requestVetted } from '#src/shared/api/vetted-redirects.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { SnapshotDownloadConfigurationError, SnapshotDownloadFailedError } from '#src/shared/model/snapshot-download-failures.ts';

/**
 * Longest time a snapshot file download may take to reach its response, redirects included, before it counts as not
 * delivered.
 */
const DOWNLOAD_TIMEOUT = Duration.seconds(30);

/**
 * Longest the body of a snapshot file may stall between two chunks before the download counts as not delivered. It is
 * checked on every pull, so a large file over a slow link keeps streaming for as long as a chunk arrives within it, and
 * a provider that stops sending is cut off; a provider that trickles a chunk just inside it is not, which
 * {@link BODY_TOTAL_TIMEOUT} bounds.
 */
const BODY_IDLE_TIMEOUT = Duration.seconds(15);

/**
 * Longest the whole body of a snapshot file may take, however steadily its chunks arrive, before the download counts as
 * not delivered: five minutes, which a file within the size cap needs at about 110 KB/s, and which no provider that
 * trickles bytes to hold the request keeps.
 */
const BODY_TOTAL_TIMEOUT = Duration.minutes(5);

/**
 * Whether a provider answered with the file or a redirect toward it, which the download vets and follows.
 */
const isSuccessOrRedirect: Predicate.Predicate<number> = Predicate.or(isSuccessfulStatus, isRedirectStatus);

/**
 * The media type a file's answer declared, when it is one of the allowed ones: a missing or other type is refused.
 */
const requireMediaType = (contentType: string | undefined): Result.Result<SnapshotFileMediaType, SnapshotFileFailure> => {
  return pipe(
    Option.fromUndefinedOr(contentType),
    Option.flatMap(fileMediaTypeOf),
    Option.match({
      onNone: () => {
        return Result.fail(mediaTypeRefused());
      },
      onSome: Result.succeed,
    }),
  );
};

/**
 * Fetches the files of snapshot downloads from their providers, byte for byte: the address of the file and of every
 * redirect is checked against the variant's hosts and the private-address rules, the declared and streamed size against
 * the cap and the declared media type against the allowlist, all before a byte is served.
 */
export class SnapshotFileSource implements SnapshotFilesPort {
  /**
   * The file source on the application's HTTP client.
   */
  static readonly layerNoDeps = Layer.effect(
    SnapshotFiles,
    Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;

      return new SnapshotFileSource(httpClient);
    }),
  );

  readonly client: HttpClient.HttpClient.With<SnapshotDownloadConfigurationError | SnapshotDownloadFailedError, Scope.Scope>;

  /**
   * Opens the target's file within the timeout, its size checked against the limit by its declared length now and by
   * the bytes that stream.
   */
  readonly download = Effect.fn('SnapshotFileSource.download')(
    {
      self: this,
    },
    function* (target: SnapshotDownloadTarget) {
      const response = yield* requestVetted(this.client, redirectsFor(target.variant), target.url);
      const { contentLength, contentType } = yield* checkDownload(response, SNAPSHOT_FILE_LIMIT);

      const mediaType = yield* domain(() => {
        return requireMediaType(contentType);
      });

      return {
        body: streamDownload(response, SNAPSHOT_FILE_LIMIT).pipe(
          Stream.timeoutOrElse({
            duration: BODY_IDLE_TIMEOUT,
            orElse: () => {
              return Stream.fail(fileNotDelivered());
            },
          }),
          Stream.interruptWhen(Effect.sleep(BODY_TOTAL_TIMEOUT).pipe(Effect.andThen(Effect.fail(fileNotDelivered())))),
        ),
        mediaType,
        size: contentLength,
      };
    },
    // The response stays in the caller's scope, which the streamed body holds open and the request closes.
    Effect.timeoutOrElse({
      duration: DOWNLOAD_TIMEOUT,
      orElse: flow(fileNotDelivered, Effect.fail),
    }),
  );

  /**
   * Uses the given HTTP client, which tests back with a stub: transport failures become failed deliveries (an unusable
   * user agent setting stays the configuration error it is), and a status that is neither success nor redirect fails
   * with its HTTP diagnostic before the body is read.
   */
  constructor(client: HttpClient.HttpClient) {
    this.client = outboundClient(client).pipe(
      HttpClient.mapRequestEffect(identifiedRequest),
      HttpClient.transformResponse(
        Effect.catchIf(HttpClientError.isHttpClientError, () => {
          return Effect.fail(fileNotDelivered());
        }),
      ),
      HttpClient.filterOrFail((response) => {
        return isSuccessOrRedirect(response.status);
      }, fileHttpFailure),
    );
  }

  /**
   * Reads the target's file into memory, cancelling the transfer once more than `maxBytes` have streamed.
   */
  read(target: SnapshotDownloadTarget, maxBytes: number) {
    return readSnapshotFile(this, target, maxBytes);
  }
}
