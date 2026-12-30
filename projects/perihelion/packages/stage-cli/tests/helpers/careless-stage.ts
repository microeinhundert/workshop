import { git, hermeticGit } from '@microeinhundert/git/testing';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { stage } from '#tests/helpers/stage-runs.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * A header whose one constant is documented as the rules ask.
 */
export const DOCUMENTED = '/**\n * The beats of a bar.\n */\nconstexpr int32 Beats = 4;\n';

/**
 * A header with a doc comment on one line, and a constant with none.
 */
export const CARELESS = '/** The beats of a bar. */\nconstexpr int32 Beats = 4;\n\nconstexpr int32 Bars = 8;\n';

/**
 * {@link CARELESS} once its comments are laid out.
 */
export const LAID_OUT = `${DOCUMENTED}\nconstexpr int32 Bars = 8;\n`;

/**
 * What the check says of the one-line doc comment of {@link CARELESS}.
 */
export const ONE_LINE = 'doc-form: a doc comment on one line, or beside its opener or closer: write a block, `/**`, ` * …` and ` */` on lines of their own. (--fix)';

/**
 * What the check says of the constant of {@link CARELESS} without a comment.
 */
export const UNDOCUMENTED = 'missing-doc: `Bars` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.';

/**
 * A temporary folder with a git repository in `repository/`, whose one commit
 * holds a stage in `apps/stage/` with the given files: the stage's folder.
 */
export const stageRepository = Effect.fnUntraced(function* (files: FileTree) {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const repository = path.join(folder, 'repository');
  const root = path.join(repository, 'apps/stage');

  yield* writeFiles(root, files);
  yield* git(repository, ['init', '--quiet']);
  yield* git(repository, ['add', '--all']);
  yield* git(repository, ['commit', '--quiet', '--message', 'Start']);

  return root;
});

/**
 * A stage with a careless header and shader, a header and a build file as the rules ask, and a table no rule reads.
 */
export const carelessStage = stageRepository({
  'Shaders/Bars.ush': CARELESS,
  'Source/Perihelion/Bars.h': CARELESS,
  'Source/Perihelion/Beats.h': DOCUMENTED,
  'Source/Perihelion/Sample.tsv': '/** no comment */',
  'Source/Stage.Target.cs': '/**\n * The game.\n */\npublic class Stage\n{\n}\n',
});

/**
 * Runs `comments` with the given arguments in a stage: how it ended.
 */
export const runComments = (root: string, args: readonly string[]) => {
  return stage(['comments', ...args]).pipe(inStage(root), hermeticGit, Effect.result);
};
