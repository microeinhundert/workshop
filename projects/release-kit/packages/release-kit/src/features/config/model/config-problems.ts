import { filesLaneProblems } from '#src/features/config/model/files-lane-problems.ts';
import { releaseFileProblems } from '#src/features/config/model/files-target-problems.ts';
import { laneProblems } from '#src/features/config/model/lane-problems.ts';
import { npmSecretProblems } from '#src/features/config/model/npm-secret-problems.ts';
import { npmStagingProblems } from '#src/features/config/model/npm-staging-problems.ts';
import { prereleaseProblems } from '#src/features/config/model/prerelease-problems.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { sharedTagProblems } from '#src/features/config/model/shared-tag-problems.ts';
import { targetProblems } from '#src/features/config/model/target-problems.ts';

/**
 * The problems of a decoded release configuration that its Schema cannot see, each naming the field and its fix: lanes
 * that `after`, a target's `lanes` or `distTags` or `prerelease` name but `lanes` does not declare or cannot serve, a
 * lane setting its source does not take, an `after` chain that loops, a workspace shipped twice in one kind,
 * targets of one workspace that cannot share its release, `files` targets that cannot be released as declared, npm
 * targets naming different token secrets and an npm staging lane without approval. None is found in a configuration
 * whose references hold.
 */
export const configProblems = (config: ReleaseConfig): readonly string[] => {
  return [...laneProblems(config.lanes), ...targetProblems(config), ...sharedTagProblems(config), ...releaseFileProblems(config), ...filesLaneProblems(config), ...prereleaseProblems(config), ...npmSecretProblems(config), ...npmStagingProblems(config)];
};
