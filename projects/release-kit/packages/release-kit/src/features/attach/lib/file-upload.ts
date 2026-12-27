import { Array, Clock, Console, Duration, Effect, Ref, Struct } from 'effect';

import { type CheckedOutVersion, releasedVersion } from '#src/features/attach/lib/checked-out-version.ts';
import { attachedLine, keptLine } from '#src/features/attach/model/attach-words.ts';
import { requireAttachable } from '#src/features/attach/model/attachable-release.ts';
import { progressLine, sentTenths } from '#src/features/attach/model/upload-progress.ts';
import type { ReadyReleaseFile } from '#src/features/kinds/lib/built-file.ts';
import { attachAsset } from '#src/features/steps/lib/github-release-step.ts';
import type { UploadProgress } from '#src/shared/model/github-records.ts';

/**
 * What says how far a file's upload is: a line once a further tenth of it is sent, since GitHub's client tells of every
 * piece of it. An upload that starts over is told from its first tenth again.
 */
const uploadReport = Effect.fnUntraced(function* (name: string) {
  const startedAt = yield* Clock.monotonicTimeNanos;
  const told = yield* Ref.make(0);

  return Effect.fnUntraced(function* (progress: UploadProgress) {
    const tenths = sentTenths(progress);
    const before = yield* Ref.getAndSet(told, tenths);

    if (tenths === before || tenths === 0) {
      return;
    }

    const now = yield* Clock.monotonicTimeNanos;

    yield* Console.log(progressLine(name, progress, Duration.nanos(now - startedAt)));
  });
});

/**
 * The GitHub Release of a version as it is now, which must take a file of a name: packing and the uploads before took
 * their time, and somebody may have rejected the version, deleted its draft or published it meanwhile.
 */
const attachableNow = Effect.fnUntraced(function* (checkedOut: CheckedOutVersion, name: string) {
  const observed = yield* releasedVersion(checkedOut);

  return yield* Effect.fromResult(requireAttachable(checkedOut.workspace.name, observed, Array.of(name)));
});

/**
 * Attaches a ready file to its version's draft, read right before ({@link attachableNow}), and says so; a file the
 * draft got meanwhile is kept. Where GitHub refuses the upload as if the draft were not there, the draft is looked at
 * again, so that one deleted during the upload is named and not taken for a missing permission.
 */
export const uploadFile = Effect.fn('uploadFile')(function* (checkedOut: CheckedOutVersion, ready: ReadyReleaseFile) {
  const release = yield* attachableNow(checkedOut, ready.name);
  const report = yield* uploadReport(ready.name);

  const { asset, kept } = yield* attachAsset(release, Struct.pick(ready, ['file', 'name']), report).pipe(
    Effect.catchReason('GitHubRequestFailed', 'GitHubRefused', (_refusal, failure) => {
      return Effect.andThen(attachableNow(checkedOut, ready.name), Effect.fail(failure));
    }),
  );

  yield* Console.log(kept ? keptLine(asset) : attachedLine(asset));
});
