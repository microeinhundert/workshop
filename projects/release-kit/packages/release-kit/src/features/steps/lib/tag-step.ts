import { Effect, Option } from 'effect';

import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { TagConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubNotAsExpected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { TagRef } from '#src/shared/model/github-records.ts';

/**
 * What the `Tag` step reads of a release: its tag and the commit it is released from.
 */
type TaggedRelease = Pick<PlannedRelease, 'commit' | 'tag'>;

/**
 * Whether the tag found is this release's: on the released commit it is done, on another it is a final failure naming
 * both, since a tag means "handled".
 */
const matchTag = (release: TaggedRelease, found: TagRef) => {
  if (found.commit === release.commit) {
    return Effect.void;
  }

  return Effect.fail(
    TagConflict.make({
      fix: `Delete the tag ${found.name} if it was made by mistake, or add a changeset that bumps the version, so the release gets a tag of its own.`,
      message: `The tag ${found.name} points at commit ${found.commit}, but this run releases commit ${release.commit}.`,
    }),
  );
};

/**
 * The tag once creating it said it is there: read it again and compare.
 */
const reprobe = Effect.fn('tagStep.reprobe')(function* (release: TaggedRelease) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.tag(release.tag);

  if (Option.isNone(found)) {
    return yield* GitHubRequestFailed.make({
      fix: 'Rerun the job: GitHub refused the tag as present but does not list it yet.',
      message: `GitHub refused to create the tag ${release.tag} as already there, yet does not list it.`,
      reason: GitHubNotAsExpected.make({}),
    });
  }

  return yield* matchTag(release, found.value);
});

/**
 * The `Tag` step: the release's tag on the released commit, made by release-kit itself. Probe: the tag, done when it
 * points at the commit. Action: create it; a tag made by another run meanwhile is compared like the probe's.
 */
export const tagStep = Effect.fn('tagStep')(function* (release: TaggedRelease) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.tag(release.tag);

  if (Option.isSome(found)) {
    return yield* matchTag(release, found.value);
  }

  return yield* gitHub
    .createTag({
      commit: release.commit,
      name: release.tag,
    })
    .pipe(
      Effect.catchTag('TagAlreadyExists', () => {
        return reprobe(release);
      }),
    );
});
