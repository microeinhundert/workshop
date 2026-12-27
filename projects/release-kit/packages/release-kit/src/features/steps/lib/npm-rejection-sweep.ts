import { Array, Effect, Option } from 'effect';

import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { deleteDrafts } from '#src/features/steps/lib/release-drafts.ts';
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
