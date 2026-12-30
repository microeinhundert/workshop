import { hermeticGit } from '@microeinhundert/git/testing';
import { type FileTree, printedBy } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';

import { stageRepository } from '#tests/helpers/careless-stage.ts';
import { stageStyle } from '#tests/helpers/laid-out-project.ts';
import { stage } from '#tests/helpers/stage-runs.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * A line of C++, and of HLSL, with its layout lost.
 */
export const CRAMPED = 'static const float  Bars=8.0;\n';

/**
 * {@link CRAMPED} as the project lays it out.
 */
export const LAID_OUT = 'static const float Bars = 8.0;\n';

/**
 * A stage in a repository, in this workspace's style, with a header and a
 * shader whose layout is lost, a header that is laid out, and the given files.
 */
export const crampedStage = Effect.fnUntraced(function* (files: FileTree = {}) {
  return yield* stageRepository({
    '.clang-format': yield* stageStyle,
    'Shaders/Bars.ush': CRAMPED,
    'Source/Bars.h': CRAMPED,
    'Source/Beats.h': LAID_OUT,
    ...files,
  });
});

/**
 * Runs `format` with the given arguments in a stage: how it ended, and the lines it printed.
 */
export const runFormat = (root: string, args: readonly string[]) => {
  return printedBy(stage(['format', ...args]).pipe(inStage(root), hermeticGit, Effect.result));
};

/**
 * What files of a stage hold.
 */
export const textsOf = Effect.fnUntraced(function* (root: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.readFileString(path.join(root, file));
    },
    {
      concurrency: 1,
    },
  );
});
