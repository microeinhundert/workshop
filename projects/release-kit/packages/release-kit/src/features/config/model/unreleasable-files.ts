import { Array, Result } from 'effect';

import { ofWorkspace, placedFiles, type PlacedFiles } from '#src/features/config/model/files-target-problems.ts';
import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';

/**
 * The problems of a `files` target beside a target of another kind of its workspace, whose release it would add its
 * files to.
 */
const siblingProblems = ({ index, target }: PlacedFiles, targets: readonly Target[]) => {
  return Array.filterMap(targets, (other, place) => {
    if (other.kind === 'files' || !ofWorkspace(target)(other)) {
      return Result.failVoid;
    }

    return Result.succeed(`\`targets[${index}]\` adds files to the release \`targets[${place}]\` makes of the same workspace, which this version of release-kit checks but cannot do yet: ship the files from a workspace of their own`);
  });
};

/**
 * The problems of the `files` targets this version of release-kit decodes and checks but cannot release whole: files
 * beside an npm or Pages target of their workspace. Loading such a configuration fails rather than leaving the files
 * out in silence.
 */
export const unreleasableProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(placedFiles(config), (placed) => {
    return siblingProblems(placed, config.targets);
  });
};
