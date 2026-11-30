import type { SnapshotDownloadTarget } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { fileMediaTypeOf, type SnapshotFileMediaType } from '@studio/image-search/shared/model/snapshot-file-format.ts';
import { Duration, Effect, flow, Layer, Option, pipe, Predicate, Result, type Scope } from 'effect';
import { HttpClient } from 'effect/http';

import { identifiedRequest } from '#src/features/snapshots/api/snapshot-file-identity.ts';
import { SNAPSHOT_FILE_LIMIT } from '#src/features/snapshots/api/snapshot-file-limit.ts';
import { redirectsFor } from '#src/features/snapshots/api/snapshot-file-redirects.ts';
import { fileHttpFailure, fileNotDelivered, mediaTypeRefused, type SnapshotFileFailure } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import { SnapshotFiles, type SnapshotFilesPort } from '#src/features/snapshots/model/snapshot-files.ts';
import { checkDownload, readDownload } from '#src/shared/api/bounded-download.ts';
import { isRedirectStatus, isSuccessfulStatus } from '#src/shared/api/http-status.ts';
import { outboundClient } from '#src/shared/api/outbound-http-client.ts';
import { requestVetted } from '#src/shared/api/vetted-redirects.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { SnapshotDownloadFailedError } from '#src/shared/model/snapshot-download-failures.ts';

/**
 * Longest time a snapshot file download may take before it counts as not delivered.
 */
const DOWNLOAD_TIMEOUT = Duration.seconds(30);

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

  readonly client: HttpClient.HttpClient.With<SnapshotDownloadFailedError, Scope.Scope>;

  /**
   * Downloads the target's file within the size limit and timeout.
   */
  readonly download = Effect.fn('SnapshotFileSource.download')(
    {
      self: this,
    },
    function* (target: SnapshotDownloadTarget) {
      const response = yield* requestVetted(this.client, redirectsFor(target.variant), target.url);
      const contentType = yield* checkDownload(response, SNAPSHOT_FILE_LIMIT);

      const mediaType = yield* domain(() => {
        return requireMediaType(contentType);
      });

      const bytes = yield* readDownload(response, SNAPSHOT_FILE_LIMIT);

      return {
        bytes,
        mediaType,
      };
    },
    // The scope releases the response stream even when a check fails before the body is read.
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: DOWNLOAD_TIMEOUT,
      orElse: flow(fileNotDelivered, Effect.fail),
    }),
  );

  /**
   * Uses the given HTTP client, which tests back with a stub: transport failures become failed deliveries, and a status
   * that is neither success nor redirect fails with its HTTP diagnostic before the body is read.
   */
  constructor(client: HttpClient.HttpClient) {
    this.client = outboundClient(client).pipe(
      HttpClient.mapRequestEffect(identifiedRequest),
      HttpClient.transformResponse(Effect.mapError(fileNotDelivered)),
      HttpClient.filterOrFail((response) => {
        return isSuccessOrRedirect(response.status);
      }, fileHttpFailure),
    );
  }
}
