import { Array, Effect, Option } from 'effect';

import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * The staged publish of a release's version on npm, none where npm holds no staging of it.
 */
export const stagingOf = Effect.fn('stagingOf')(function* (release: LaneRelease) {
  const npm = yield* Npm;
  const staged = yield* npm.stagedPublishes(release.workspace);

  return Array.findFirst(staged, (candidate) => {
    return candidate.version === release.version;
  });
});

/**
 * Deletes every draft GitHub Release on a release's tag, keeping the tag and any published release.
 */
export const deleteDrafts = Effect.fn('deleteDrafts')(function* (release: LaneRelease) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(release.tag);

  yield* Effect.forEach(
    Array.filter(found, (candidate) => {
      return candidate.draft;
    }),
    (draft) => {
      return gitHub.deleteRelease(draft.id);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Clears what is left of a version whose rejection is recorded: the staged publish npm still holds (a run in flight
 * staged it after a maintainer's `reject` looked) is rejected, and every draft GitHub Release on its tag deleted; the
 * tag stays. Probe: npm's staged publishes and the tag's releases, so a second sweep writes nothing.
 */
export const sweepRejected = Effect.fn('sweepRejected')(function* (release: LaneRelease) {
  const npm = yield* Npm;
  const staging = yield* stagingOf(release);

  if (Option.isSome(staging)) {
    yield* npm.rejectStage(staging.value.stageId);
  }

  yield* deleteDrafts(release);
});
