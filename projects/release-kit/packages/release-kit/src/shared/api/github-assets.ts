import { Array, Duration, Effect, type FileSystem, Function, Option, pipe, Schema, Stream, String } from 'effect';
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { assetOf, decodeAsset, decodeRelease, releaseOf } from '#src/shared/api/github-bodies.ts';
import { readCall, sendRead } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, type GitHubCall, onSuccess, refusedBy, repositoryUrl, unreadable, wordedFor } from '#src/shared/api/github-rest.ts';
import { openUpload, type SentContent, type UploadBody } from '#src/shared/api/github-upload-body.ts';
import { rerunSentence, rerunWords } from '#src/shared/api/run-place.ts';
import { AssetAlreadyExists, GitHubAnswerBroken, GitHubFileFailed, GitHubNotAsExpected, GitHubRequestFailed, GitHubUploadAltered } from '#src/shared/model/github-failures.ts';
import { type AssetUpload, isUploaded, type ReleaseAsset, type UploadProgress } from '#src/shared/model/github-records.ts';

/**
 * The id of a release's asset of a name, failing where the release has none whole.
 */
const assetId = Effect.fnUntraced(function* (connection: GitHubConnection, release: number, name: string) {
  const repository = yield* repositoryUrl(connection);
  const found = yield* sendRead(connection, readCall(`${repository}/releases/${release}`, `reading GitHub Release ${release} to find ${name}`, 'contents: read'), decodeRelease);

  const asset = Array.findFirst(releaseOf(found).assets, (candidate) => {
    return candidate.name === name && isUploaded(candidate);
  });

  if (Option.isNone(asset)) {
    return yield* GitHubRequestFailed.make({
      fix: 'Rerun the job, so that its plan sees the release as it is now.',
      message: `GitHub Release ${release} has no asset ${name}, or only one whose upload broke off.`,
      reason: GitHubNotAsExpected.make({}),
    });
  }

  return asset.value.id;
});

/**
 * How long a release asset's download may take once GitHub answered: a site build is larger than any answer of the API.
 */
const DOWNLOAD_TIME = Duration.minutes(10);

/**
 * The most redirects a download follows: GitHub sends an asset's bytes from its storage, one redirect away.
 */
const MOST_REDIRECTS = 5;

/**
 * The connection whose retried requests follow redirects themselves, so that a redirect to another host is sent
 * without the token (`HttpClient.followRedirects` drops `authorization` across origins), where `fetch` would follow it
 * with whatever headers it keeps.
 */
const followingRedirects = (connection: GitHubConnection): GitHubConnection => {
  return {
    ...connection,
    retrying: HttpClient.followRedirects(connection.retrying, MOST_REDIRECTS),
  };
};

/**
 * Streams an answer's bytes into a file, failing where the file cannot be written; a GitHub that breaks off the answer
 * midway cannot answer now, which a rerun clears.
 */
const streamedTo = (fileSystem: FileSystem.FileSystem, call: GitHubCall, file: string) => {
  return (response: HttpClientResponse.HttpClientResponse) => {
    const bytes = Stream.mapError(response.stream, (error) => {
      return GitHubAnswerBroken.make({
        message: `GitHub broke off its answer, ${call.doing}: ${error.message}.`,
      });
    });

    return Stream.run(bytes, fileSystem.sink(file)).pipe(
      Effect.catchTag('PlatformError', (error) => {
        return GitHubRequestFailed.make({
          fix: 'Check that the runner can write there, then rerun the job.',
          message: `${file} could not be written, ${call.doing}: ${error.message}.`,
          reason: GitHubFileFailed.make({}),
        });
      }),
    );
  };
};

/**
 * Writes a release's asset of a name to a file (`GET /releases/assets/{id}` with `accept: application/octet-stream`,
 * which GitHub answers with a redirect to its storage), streaming its bytes within {@link DOWNLOAD_TIME}.
 */
export const downloadAsset = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem) => {
  return Effect.fn('GitHub.downloadAsset')(function* (release: number, name: string, file: string) {
    const repository = yield* repositoryUrl(connection);
    const id = yield* assetId(connection, release, name);

    const call: GitHubCall = {
      answerTime: DOWNLOAD_TIME,
      doing: `downloading ${name} from GitHub Release ${release}`,
      permission: 'contents: read',
      request: HttpClientRequest.get(`${repository}/releases/assets/${id}`).pipe(HttpClientRequest.setHeader('accept', 'application/octet-stream')),
    };

    yield* exchange(followingRedirects(connection), call, onSuccess(call, streamedTo(fileSystem, call, file))).pipe(
      Effect.provideService(
        FetchHttpClient.RequestInit,
        FetchHttpClient.RequestInit.of({
          redirect: 'manual',
        }),
      ),
    );
  });
};

/**
 * The body GitHub refuses an upload with, of which release-kit reads what each error is.
 */
const UploadRefusalSchema = Schema.Struct({
  errors: Schema.Array(
    Schema.Struct({
      code: Schema.String.pipe(Schema.optionalKey),
    }),
  ),
});

/**
 * Reads the errors of an upload GitHub refused.
 */
const decodeUploadRefusal = HttpClientResponse.schemaBodyJson(UploadRefusalSchema);

/**
 * Deletes a release's asset by its id (`DELETE /releases/assets/{id}`); one already gone (404) counts as deleted.
 */
export const deleteAsset = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.deleteAsset')(function* (asset: number) {
    const repository = yield* repositoryUrl(connection);

    const call: GitHubCall = {
      doing: `deleting release asset ${asset}`,
      permission: 'contents: write',
      request: HttpClientRequest.delete(`${repository}/releases/assets/${asset}`),
    };

    yield* exchange(connection, call, (response) => {
      return HttpClientResponse.matchStatus(response, {
        '2xx': Function.constant(Effect.void),
        404: Function.constant(Effect.void),
        orElse: refusedBy(call),
      });
    });
  });
};

/**
 * The address a release takes uploads at: its `upload_url` without the URI template that ends it.
 */
const uploadAddress = Effect.fnUntraced(function* (connection: GitHubConnection, release: number, doing: string) {
  const repository = yield* repositoryUrl(connection);

  const call: GitHubCall = {
    doing,
    permission: 'contents: write',
    request: HttpClientRequest.get(`${repository}/releases/${release}`),
  };

  const found = yield* exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapError(decodeRelease(response), unreadable(doing));
    }),
  );

  return pipe(found.upload_url, String.replace(/\{[^}]*\}$/u, ''));
});

/**
 * The failure of an upload GitHub refused with 422: `AssetAlreadyExists` where it says that the name is taken, whether
 * by a whole asset or by one an upload left behind; the refusal otherwise.
 */
const refusedUpload = Effect.fnUntraced(function* (call: GitHubCall, upload: AssetUpload, response: HttpClientResponse.HttpClientResponse) {
  const refusal = yield* Effect.option(decodeUploadRefusal(response));

  const nameTaken = Option.exists(refusal, ({ errors }) => {
    return Array.some(errors, ({ code }) => {
      return code === 'already_exists';
    });
  });

  if (nameTaken) {
    return yield* AssetAlreadyExists.make({
      asset: upload.name,
    });
  }

  return yield* refusedBy(call)(response);
});

/**
 * Reads GitHub's answer to an upload: the asset it recorded, or why it refused it.
 */
const uploadAnswer = (call: GitHubCall, upload: AssetUpload) => {
  return (response: HttpClientResponse.HttpClientResponse) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': (uploaded) => {
        return Effect.mapBoth(decodeAsset(uploaded), {
          onFailure: unreadable(call.doing),
          onSuccess: assetOf,
        });
      },
      422: (refused) => {
        return refusedUpload(call, upload, refused);
      },
      orElse: refusedBy(call),
    });
  };
};

/**
 * Whether GitHub recorded what was sent: the asset whole, of the size sent, and of the digest sent where GitHub gave
 * one. A GitHub that records no digests (an older GitHub Enterprise Server) is held to the state and the size alone.
 */
const isRecordedAsSent = (recorded: ReleaseAsset, sent: SentContent) => {
  const digestDiffers = Option.exists(recorded.digest, (digest) => {
    return digest !== sent.digest;
  });

  if (!isUploaded(recorded) || digestDiffers) {
    return false;
  }

  return recorded.size === sent.size;
};

/**
 * Deletes an asset GitHub recorded as something else than was sent, and fails naming both. Where it cannot be deleted
 * either, the fix has a person do it, since the next run would take the asset as attached.
 */
const discardAltered = Effect.fnUntraced(function* (connection: GitHubConnection, recorded: ReleaseAsset, sent: SentContent) {
  const digest = Option.getOrElse(recorded.digest, Function.constant('no digest'));
  const difference = `GitHub recorded ${recorded.name} as ${recorded.state} with ${recorded.size} bytes and ${digest}, but release-kit sent ${sent.size} bytes with ${sent.digest}`;

  yield* Effect.mapError(deleteAsset(connection)(recorded.id), (failure) => {
    return GitHubRequestFailed.make({
      fix: `Delete the asset ${recorded.name} from its GitHub Release by hand before you ${rerunWords(connection.place)}, since a run takes it as attached.`,
      message: `${difference}. It could not be deleted: ${failure.message}`,
      reason: GitHubUploadAltered.make({}),
    });
  });

  return yield* GitHubRequestFailed.make({
    fix: `${rerunSentence(connection.place)}, which uploads the file again; should it happen again, check what stands between the machine and GitHub, such as a proxy.`,
    message: `${difference}, so release-kit deleted it.`,
    reason: GitHubUploadAltered.make({}),
  });
});

/**
 * The request that uploads a file under a name: its bytes as a stream, under the file's length.
 */
const uploadRequest = (address: string, name: string, body: UploadBody) => {
  return HttpClientRequest.post(address).pipe(
    HttpClientRequest.setUrlParams({
      name,
    }),
    HttpClientRequest.bodyStream(body.stream, {
      contentLength: body.size,
      contentType: 'application/octet-stream',
    }),
  );
};

/**
 * Uploads a file to a release as a stream, once, and checks that GitHub recorded what was sent, deleting the asset and
 * failing where it did not. The upload has no limit as a whole: it fails once no byte has moved for a minute, or once
 * GitHub has not answered five minutes after the last one ({@link openUpload}). Fails `AssetAlreadyExists` where the
 * release has an asset of that name, whole or not. `onProgress` is told of the bytes sent after each piece.
 */
export const uploadAsset = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem) => {
  return Effect.fn('GitHub.uploadAsset')(function* (release: number, upload: AssetUpload, onProgress: (progress: UploadProgress) => Effect.Effect<void> = Function.constant(Effect.void)) {
    const doing = `uploading ${upload.name} to GitHub Release ${release}`;
    const address = yield* uploadAddress(connection, release, doing);

    const body = yield* openUpload(fileSystem, {
      doing,
      onProgress,
      upload,
    }).pipe(Effect.mapError(wordedFor(connection.place)));

    const call: GitHubCall = {
      doing,
      failed: body.failed,
      permission: 'contents: write',
      request: uploadRequest(address, upload.name, body),
    };

    const uploading: GitHubConnection = {
      ...connection,
      once: connection.uploading,
    };

    const recorded = yield* exchange(uploading, call, uploadAnswer(call, upload));
    const sent = yield* body.sent;

    if (!isRecordedAsSent(recorded, sent)) {
      return yield* discardAltered(connection, recorded, sent);
    }

    return recorded;
  });
};
