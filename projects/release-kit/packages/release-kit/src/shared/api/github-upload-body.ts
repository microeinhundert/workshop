import { ByteSize, Clock, Deferred, Duration, Effect, type FileSystem, Ref, Stream } from 'effect';

import { type ContentHash, startContentHash } from '#src/shared/api/content-digest.ts';
import { GitHubFileFailed, GitHubRequestFailed, GitHubUnavailable } from '#src/shared/model/github-failures.ts';
import type { AssetUpload, UploadProgress } from '#src/shared/model/github-records.ts';

/**
 * How long an upload may stand still before it counts as one GitHub no longer takes. The whole upload has no limit,
 * since a large file on a slow connection takes long and still moves.
 */
const STANDSTILL_LIMIT = Duration.seconds(60);

/**
 * How long GitHub may take to answer an upload once it has the last byte: it stores the file and digests it first.
 */
const ANSWER_LIMIT = Duration.minutes(5);

/**
 * What is uploaded and what is told of it.
 */
interface UploadSource {
  /**
   * What release-kit is doing, for a failure's message.
   */
  readonly doing: string;
  /**
   * Told of the bytes sent so far after each piece of the file; the next piece waits for it.
   */
  readonly onProgress: (progress: UploadProgress) => Effect.Effect<void>;
  readonly upload: AssetUpload;
}

/**
 * The content an upload has sent so far: its digest (`sha256:<hex>`) and its size in bytes.
 */
export interface SentContent {
  readonly digest: string;
  readonly size: number;
}

/**
 * A file on its way to GitHub.
 */
export interface UploadBody {
  /**
   * Ends only with a failure: a file that could not be read to its end, or an upload GitHub no longer takes or never
   * answers. The request is raced with it.
   */
  readonly failed: Effect.Effect<never, GitHubRequestFailed | GitHubUnavailable>;
  readonly sent: Effect.Effect<SentContent>;
  readonly size: number;
  readonly stream: Stream.Stream<Uint8Array>;
}

/**
 * How far an upload is, with the monotonic clock's reading when it last moved.
 */
interface Movement {
  readonly movedAt: bigint;
  readonly sent: number;
}

/**
 * The failure of a file that is not there to read, or not to its end.
 */
const unreadableFile = (upload: AssetUpload, detail: string) => {
  return GitHubRequestFailed.make({
    fix: 'Rerun the job from its build stage, so that the release asset is built again.',
    message: `The file to upload as ${upload.name} could not be read: ${detail}.`,
    reason: GitHubFileFailed.make({}),
  });
};

/**
 * The failure of an upload that stood still for its limit: before its last byte GitHub takes no more of it, after it
 * GitHub gives no answer.
 */
const stoodStill = (progress: UploadProgress, doing: string) => {
  if (progress.sent < progress.size) {
    return GitHubUnavailable.make({
      message: `GitHub took no byte for ${Duration.toSeconds(STANDSTILL_LIMIT)} seconds after ${progress.sent} of ${progress.size} bytes, ${doing}.`,
    });
  }

  return GitHubUnavailable.make({
    message: `GitHub did not answer within ${Duration.toMinutes(ANSWER_LIMIT)} minutes of the last of ${progress.size} bytes, ${doing}.`,
  });
};

/**
 * An upload under way: its source and size, and what is known of the bytes sent so far.
 */
interface OpenUpload {
  readonly hash: ContentHash;
  readonly movement: Ref.Ref<Movement>;
  readonly size: number;
  readonly source: UploadSource;
}

/**
 * Waits for as long as an upload may stand still from its last movement, and fails where it has not moved since:
 * {@link STANDSTILL_LIMIT} while bytes are left to send, {@link ANSWER_LIMIT} after the last one.
 */
const watchMovement = ({ movement, size, source }: OpenUpload) => {
  /**
   * Sleeps until the upload has stood still for its limit, or fails where it has.
   */
  const check = Effect.gen(function* () {
    const { movedAt, sent } = yield* Ref.get(movement);
    const now = yield* Clock.monotonicTimeNanos;
    const limit = sent < size ? STANDSTILL_LIMIT : ANSWER_LIMIT;
    const left = Duration.subtract(limit, Duration.nanos(now - movedAt));

    if (Duration.isGreaterThan(left, Duration.zero)) {
      return yield* Effect.sleep(left);
    }

    return yield* stoodStill(
      {
        sent,
        size,
      },
      source.doing,
    );
  });

  return Effect.forever(check);
};

/**
 * Records that an upload moved by a number of bytes, returning how many it has sent now.
 */
const moveBy = Effect.fnUntraced(function* (movement: Ref.Ref<Movement>, bytes: number) {
  const movedAt = yield* Clock.monotonicTimeNanos;

  const moved = yield* Ref.updateAndGet(movement, ({ sent }) => {
    return {
      movedAt,
      sent: sent + bytes,
    };
  });

  return moved.sent;
});

/**
 * The size of the file to upload, in bytes, which the upload announces before it sends the first.
 */
const uploadSize = (fileSystem: FileSystem.FileSystem, upload: AssetUpload) => {
  return Effect.mapBoth(fileSystem.stat(upload.file), {
    onFailure: (error) => {
      return unreadableFile(upload, error.message);
    },
    onSuccess: (info) => {
      return ByteSize.toNumberUnsafe(info.size);
    },
  });
};

/**
 * Digests and reports a piece about to be sent.
 */
const passPiece = ({ hash, movement, size, source }: OpenUpload) => {
  return Effect.fnUntraced(function* (bytes: Uint8Array) {
    yield* hash.add(bytes);

    const sent = yield* moveBy(movement, bytes.length);

    yield* source.onProgress({
      sent,
      size,
    });
  });
};

/**
 * Fails where the file ended before the size it had when the upload began.
 */
const checkWhole = Effect.fnUntraced(function* ({ movement, size, source }: OpenUpload) {
  const { sent } = yield* Ref.get(movement);

  if (sent < size) {
    return yield* unreadableFile(source.upload, `it ended after ${sent} of its ${size} bytes`);
  }
});

/**
 * The content an upload has sent so far.
 */
const sentContent = Effect.fnUntraced(function* ({ hash, movement }: OpenUpload) {
  const { sent } = yield* Ref.get(movement);
  const digest = yield* hash.digest;

  const content: SentContent = {
    digest,
    size: sent,
  };

  return content;
});

/**
 * The file's pieces, each passed on ({@link passPiece}) as the connection takes it, failing where the file cannot be
 * read to its size.
 */
const pieces = (fileSystem: FileSystem.FileSystem, open: OpenUpload) => {
  const file = fileSystem.stream(open.source.upload.file, {
    bytesToRead: open.size,
  });

  return file.pipe(
    Stream.mapError((error) => {
      return unreadableFile(open.source.upload, error.message);
    }),
    Stream.tap(passPiece(open)),
    Stream.onEnd(checkWhole(open)),
  );
};

/**
 * Opens a file as the body of an upload: a stream of exactly the size it announces, read only as fast as the
 * connection takes it, so that memory stays the same whatever the file's size. Each piece is digested and reported as
 * it is handed on. A file that cannot be read to that size leaves the stream open and ends the request through
 * `failed`, since a body that fails reads as a connection that broke.
 */
export const openUpload = Effect.fnUntraced(function* (fileSystem: FileSystem.FileSystem, source: UploadSource) {
  const size = yield* uploadSize(fileSystem, source.upload);
  const hash = yield* startContentHash;
  const unread = yield* Deferred.make<never, GitHubRequestFailed>();
  const movedAt = yield* Clock.monotonicTimeNanos;

  const movement = yield* Ref.make<Movement>({
    movedAt,
    sent: 0,
  });

  const open: OpenUpload = {
    hash,
    movement,
    size,
    source,
  };

  const body: UploadBody = {
    failed: Effect.raceFirst(Deferred.await(unread), watchMovement(open)),
    sent: sentContent(open),
    size,
    stream: Stream.catch(pieces(fileSystem, open), (failure) => {
      return Stream.fromEffectDrain(Effect.andThen(Deferred.fail(unread, failure), Effect.never));
    }),
  };

  return body;
});
