import { Array, Match, Option, Result } from 'effect';

import { ofWorkspace, placedFiles, type PlacedFiles } from '#src/features/config/model/files-target-problems.ts';
import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import type { ReleaseFile } from '#src/features/config/model/release-files.ts';

/**
 * What this version of release-kit cannot do about a file with a builder, and what to write instead; none for a file
 * the workflow's build job builds.
 */
const builderProblem = ({ builder }: ReleaseFile, at: string) => {
  return Match.value(builder).pipe(
    Match.when(Match.undefined, Option.none<string>),
    Match.when('person', () => {
      return Option.some(`\`${at}.builder\` is \`person\`, which this version of release-kit checks but cannot wait for yet: let the workflow build the file, or attach it by hand to a release release-kit does not make`);
    }),
    Match.orElse(() => {
      return Option.some(`\`${at}.builder\` names a runner of its own (\`runsOn\`), which this version of release-kit checks but cannot build on yet: leave \`builder\` out, so that the workflow’s build job builds the file`);
    }),
  );
};

/**
 * The problems of the files of a target that something other than the workflow's build job builds
 * ({@link builderProblem}).
 */
const builderProblems = ({ index, target }: PlacedFiles) => {
  return Array.getSomes(
    Array.map(target.files, (file, place) => {
      return builderProblem(file, `targets[${index}].files[${place}]`);
    }),
  );
};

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
 * The problems of the `files` targets this version of release-kit decodes and checks but cannot release whole: a file a
 * person or a runner of its own builds, and files beside an npm or Pages target of their workspace. Loading such a
 * configuration fails rather than leaving the files out in silence.
 */
export const unreleasableProblems = (config: ReleaseConfig): readonly string[] => {
  return Array.flatMap(placedFiles(config), (placed) => {
    return [...builderProblems(placed), ...siblingProblems(placed, config.targets)];
  });
};
