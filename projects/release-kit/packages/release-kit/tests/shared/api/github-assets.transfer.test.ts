import { NodeHttpServerRequest } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Clock, Deferred, Duration, Effect, Fiber, FileSystem, Number, Option, Path, Ref, Stream } from 'effect';
import { HttpServerResponse } from 'effect/http';
import { TestClock } from 'effect/testing';

import { GitHubFileFailed, GitHubRequestFailed, GitHubUnanswered } from '#src/shared/model/github-failures.ts';
import type { UploadProgress } from '#src/shared/model/github-records.ts';
import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';
import { heldBuffers } from '#tests/helpers/held-memory.ts';
import { LIVE_PLATFORM } from '#tests/helpers/live-contracts.ts';
import { BEYOND_BUFFERS, MEBIBYTE, requestsOf, smallFile, sparseFile, UPLOADED, uploadTo } from '#tests/helpers/upload-case.ts';
import { answerAsset, takeUpload, uploadServer } from '#tests/helpers/upload-server.ts';

/**
 * How long the upload of a large file may take, in milliseconds: it takes under
 * a second alone, and many times that where the machine is busy with other work.
 */
const LARGE_UPLOAD_TIMEOUT = 30_000;

/**
 * Runs an upload, moving the test clock on only once the server has come as far as it says in `reached`: before that,
 * the clock would run out on requests that a busy machine is slow to send.
 */
const elapsedFrom = Effect.fnUntraced(function* <Value, Failure, Requirements>(reached: Deferred.Deferred<void>, upload: Effect.Effect<Value, Failure, Requirements>) {
  const fiber = yield* Effect.forkChild(upload);

  yield* Deferred.await(reached).pipe(inRealTime('the server taking the upload'));

  return yield* withRetriesElapsed(Fiber.join(fiber));
});

// Each case has a test clock of its own, which starts at zero: they read how far it went.
layer(LIVE_PLATFORM, {
  buildPerTest: true,
})('GitHub release assets: the transfer', (it) => {
  it.effect('sends a file under its length and answers the asset GitHub recorded', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: takeUpload,
      });

      const reports = yield* Ref.make<readonly UploadProgress[]>([]);

      const file = yield* sparseFile(MEBIBYTE + 1);

      const asset = yield* uploadTo(server.origin, file, (progress) => {
        return Ref.update(reports, Array.append(progress));
      });

      const [, upload] = yield* server.seen;
      const reported = yield* Ref.get(reports);

      assert.strictEqual(asset.size, MEBIBYTE + 1);
      assert.strictEqual(asset.state, 'uploaded');
      deepStrictEqual(upload, {
        authorization: Option.some('Bearer ghs_scripted'),
        length: Option.some(`${MEBIBYTE + 1}`),
        request: 'POST /upload?name=widgets-1.3.0.zip',
        transfer: Option.none(),
      });
      assert.deepStrictEqual(
        Array.last(reported),
        Option.some({
          sent: MEBIBYTE + 1,
          size: MEBIBYTE + 1,
        }),
      );
      assert.strictEqual(reported.length, 17);
    });
  });

  it.effect('uploads an empty file', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: takeUpload,
      });

      const file = yield* sparseFile(0);

      const asset = yield* uploadTo(server.origin, file);

      assert.strictEqual(asset.size, 0);
    });
  });

  it.effect(
    'holds a fraction of a large file in memory',
    () => {
      return Effect.gen(function* () {
        const size = 256 * MEBIBYTE;
        const peak = yield* Ref.make(0);

        const server = yield* uploadServer({
          onUpload: (request) => {
            return Stream.runDrain(request.stream).pipe(
              Effect.orDie,
              Effect.andThen(
                answerAsset({
                  size,
                }),
              ),
            );
          },
        });

        const file = yield* sparseFile(size);

        yield* uploadTo(server.origin, file, () => {
          return Effect.flatMap(heldBuffers, (held) => {
            return Ref.update(peak, Number.max(held));
          });
        });

        const most = yield* Ref.get(peak);

        assert.isBelow(most, size / 2);
      });
    },
    LARGE_UPLOAD_TIMEOUT,
  );

  it.effect('goes on for as long as bytes move, however long the whole takes', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: takeUpload,
      });

      const file = yield* sparseFile(MEBIBYTE);

      const asset = yield* uploadTo(server.origin, file, () => {
        return TestClock.adjust(Duration.seconds(50));
      });

      const now = yield* Clock.currentTimeMillis;

      assert.strictEqual(asset.size, MEBIBYTE);
      assert.isAbove(now, Duration.toMillis(Duration.minutes(10)));
    });
  });

  it.effect('fails an upload no byte of which moved for a minute, having sent it once', () => {
    return Effect.gen(function* () {
      const movedAt = yield* Ref.make(0);
      // The server never learns that a connection it does not read was closed, so the case ends its answer itself.
      const over = yield* Deferred.make<void>();
      const begun = yield* Deferred.make<void>();

      const server = yield* uploadServer({
        onUpload: Effect.fnUntraced(function* () {
          yield* Deferred.succeed(begun, undefined);
          yield* Deferred.await(over);

          return HttpServerResponse.empty();
        }),
      });

      const file = yield* sparseFile(BEYOND_BUFFERS);

      const upload = uploadTo(server.origin, file, () => {
        return Effect.flatMap(Clock.currentTimeMillis, (now) => {
          return Ref.set(movedAt, now);
        });
      });

      const failure = yield* elapsedFrom(begun, upload).pipe(Effect.ensuring(Deferred.succeed(over, undefined)), Effect.flip);

      const stoodFor = (yield* Clock.currentTimeMillis) - (yield* Ref.get(movedAt));
      const requests = yield* requestsOf(server);

      assert.match(failure.message, /^GitHub took no byte for 60 seconds after \d+ of 33554432 bytes, uploading widgets-1\.3\.0\.zip to GitHub Release 7; release-kit sent it once/u);
      assert.isAtLeast(stoodFor, Duration.toMillis(Duration.seconds(60)));
      assert.isAtMost(stoodFor, Duration.toMillis(Duration.seconds(90)));
      assert.deepStrictEqual(requests, UPLOADED);
    });
  });

  it.effect('fails an upload GitHub did not answer within five minutes of its last byte', () => {
    return Effect.gen(function* () {
      const taken = yield* Deferred.make<void>();

      const server = yield* uploadServer({
        onUpload: (request) => {
          return Stream.runDrain(request.stream).pipe(Effect.orDie, Effect.andThen(Deferred.succeed(taken, undefined)), Effect.andThen(Effect.never));
        },
      });

      const file = yield* smallFile;

      const failure = yield* elapsedFrom(taken, uploadTo(server.origin, file)).pipe(Effect.flip);
      const requests = yield* requestsOf(server);
      const now = yield* Clock.currentTimeMillis;

      deepStrictEqual(
        failure,
        GitHubRequestFailed.make({
          fix: 'Rerun the job once GitHub answers again; the rerun finds what GitHub may have made of this request.',
          message: 'GitHub did not answer within 5 minutes of the last of 7 bytes, uploading widgets-1.3.0.zip to GitHub Release 7; release-kit sent it once, since GitHub may have acted on it.',
          reason: GitHubUnanswered.make({}),
        }),
      );
      assert.isAtLeast(now, Duration.toMillis(Duration.minutes(5)));
      assert.isAtMost(now, Duration.toMillis(Duration.minutes(6)));
      assert.deepStrictEqual(requests, UPLOADED);
    });
  });

  it.effect('fails an upload whose connection was cut, having sent it once', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: (request) => {
          return Effect.sync(() => {
            NodeHttpServerRequest.toIncomingMessage(request).socket.destroy();

            return HttpServerResponse.empty();
          });
        },
      });

      const file = yield* sparseFile(BEYOND_BUFFERS);

      const failure = yield* uploadTo(server.origin, file).pipe(Effect.flip);
      const requests = yield* requestsOf(server);

      assert.strictEqual(failure.message, 'GitHub could not be reached (TransportError), uploading widgets-1.3.0.zip to GitHub Release 7; release-kit sent it once, since GitHub may have acted on it.');
      assert.deepStrictEqual(requests, UPLOADED);
    });
  });

  it.effect('fails a file that is not there before it uploads anything', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: takeUpload,
      });

      const failure = yield* uploadTo(server.origin, '/nowhere/widgets-1.3.0.zip').pipe(Effect.flip);
      const requests = yield* requestsOf(server);

      deepStrictEqual(
        failure,
        GitHubRequestFailed.make({
          fix: 'Rerun the job from its build stage, so that the release asset is built again.',
          message: failure.message,
          reason: GitHubFileFailed.make({}),
        }),
      );
      assert.deepStrictEqual(requests, Array.take(UPLOADED, 1));
    });
  });

  it.effect('fails a file that cannot be read once its upload began', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const file = yield* smallFile;

      const server = yield* uploadServer({
        onUpload: takeUpload,
      });

      // A folder has a size, but no bytes to read.
      const failure = yield* uploadTo(server.origin, path.dirname(file)).pipe(Effect.flip);

      assert.match(failure.message, /^The file to upload as widgets-1\.3\.0\.zip could not be read: /u);
    });
  });

  it.effect('fails a file that grew shorter while it was uploaded', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const file = yield* sparseFile(BEYOND_BUFFERS);

      const server = yield* uploadServer({
        onUpload: takeUpload,
      });

      const failure = yield* uploadTo(server.origin, file, () => {
        return Effect.orDie(fileSystem.truncate(file, MEBIBYTE));
      }).pipe(Effect.flip);

      assert.strictEqual(failure.message, 'The file to upload as widgets-1.3.0.zip could not be read: it ended after 1048576 of its 33554432 bytes.');
    });
  });
});
