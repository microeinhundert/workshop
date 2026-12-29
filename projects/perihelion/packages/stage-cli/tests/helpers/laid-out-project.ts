import { git } from '@microeinhundert/git/testing';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path, String } from 'effect';

import { stageFile } from '#tests/helpers/stage-workspace.ts';

/**
 * A header, and a shader, as the project lays them out, for a project whose case is about another file: it holds both
 * folders of the sources, without which no command reads any.
 */
const LAID_OUT = {
  'Shaders/LaidOut.ush': '#pragma once\n',
  'Source/LaidOut.h': '#pragma once\n',
};

/**
 * The files of a project in a git repository of its own, in a folder
 * `project/` of a temporary one, so that a case may put files beside it.
 */
export const projectOf = Effect.fnUntraced(function* (files: FileTree) {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const root = path.join(folder, 'project');

  yield* writeFiles(root, files);
  yield* git(root, ['init', '--quiet']);

  return root;
});

/**
 * The text of the stage's `.clang-format`.
 */
export const stageStyle = stageFile('.clang-format');

/**
 * A project with the stage's `.clang-format`, a shader and a header laid out in it, and the given files, and with
 * a further setting in the style of the C++ where one is given.
 */
export const projectWith = Effect.fnUntraced(function* (sources: FileTree, setting = '') {
  const style = yield* stageStyle;

  return yield* projectOf({
    '.clang-format': String.replace(style, 'Language: Cpp\n', `Language: Cpp\n${setting}`),
    ...LAID_OUT,
    ...sources,
  });
});
