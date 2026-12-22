import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { packageRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { checkComments } from '#src/features/comments/lib/comment-check.ts';
import { CommentFilesUnnamed, CommentFindingsReported, CommentSourcesMissing } from '#src/features/comments/model/comment-failures.ts';
import { checkSources } from '#src/shared/lib/source-format.ts';
import { inStage } from '#tests/helpers/stage-fixtures.ts';
import { stage } from '#tests/helpers/stage-runs.ts';

/**
 * A header whose one constant is documented as the rules ask.
 */
const DOCUMENTED = '/**\n * The beats of a bar.\n */\nconstexpr int32 Beats = 4;\n';

/**
 * A header with a doc comment on one line, and a constant with none.
 */
const CARELESS = '/** The beats of a bar. */\nconstexpr int32 Beats = 4;\n\nconstexpr int32 Bars = 8;\n';

/**
 * {@link CARELESS} once its comments are laid out.
 */
const LAID_OUT = `${DOCUMENTED}\nconstexpr int32 Bars = 8;\n`;

/**
 * What the check says of the one-line doc comment of {@link CARELESS}.
 */
const ONE_LINE = 'doc-form: a doc comment on one line, or beside its opener or closer: write a block, `/**`, ` * …` and ` */` on lines of their own. (--fix)';

/**
 * What the check says of the constant of {@link CARELESS} without a comment.
 */
const UNDOCUMENTED = 'missing-doc: `Bars` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.';

/**
 * A temporary stage below a repository's folder, with a careless header and shader, a header and a build file as the
 * rules ask, and a table no rule reads: the stage's folder.
 */
const carelessStage = Effect.gen(function* () {
  const path = yield* Path.Path;

  const repository = yield* temporaryDirectory({
    'apps/stage/Shaders/Bars.ush': CARELESS,
    'apps/stage/Source/Perihelion/Bars.h': CARELESS,
    'apps/stage/Source/Perihelion/Beats.h': DOCUMENTED,
    'apps/stage/Source/Perihelion/Sample.tsv': '/** no comment */',
    'apps/stage/Source/Stage.Target.cs': '/**\n * The game.\n */\npublic class Stage\n{\n}\n',
  });

  return path.join(repository, 'apps/stage');
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Comments command', (it) => {
  it.effect('counts what it finds in Source/ and Shaders/ by rule, without failing while the source is not swept', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;
      const result = yield* stage(['comments']).pipe(inStage(root), Effect.result);
      const printed = yield* TestConsole.logLines;

      assertSuccess(result, undefined);
      assert.deepStrictEqual(printed, ['comments: 4 problems in 2 of the 4 files of Source/ and Shaders/, reported and not failed on yet; `npm run -s comments -- Source Shaders` lists them:', '  doc-form: 2, 2 of them settled by --fix', '  missing-doc: 2']);
    });
  });

  it.effect('fails on the same source, listing every problem, once the whole source is held to the rules', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;

      const result = yield* Effect.result(
        checkComments({
          holdsWholeSource: true,
          names: [],
          root,
          shouldFix: false,
        }),
      );

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`Shaders/Bars.ush:1 ${ONE_LINE}`, `Shaders/Bars.ush:4 ${UNDOCUMENTED}`, `Source/Perihelion/Bars.h:1 ${ONE_LINE}`, `Source/Perihelion/Bars.h:4 ${UNDOCUMENTED}`]);
      assertFailure(
        result,
        CommentFindingsReported.make({
          count: 4,
          message: 'comments: 4 problems in 2 of 4 files, listed above; `npm run -s comments -- --fix <files>` settles 2 of them.',
        }),
      );
    });
  });

  it.effect('fails on the files it is given, by their path from the stage or from the repository, each problem with its place and what to write, and leaves out what is no source', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;
      const result = yield* stage(['comments', 'Source/Perihelion/Beats.h', 'apps/stage/Source/Perihelion/Bars.h', 'Source/Perihelion/Sample.tsv', 'docs/gone.md']).pipe(inStage(root), Effect.result);
      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`Source/Perihelion/Bars.h:1 ${ONE_LINE}`, `Source/Perihelion/Bars.h:4 ${UNDOCUMENTED}`]);
      assertFailure(
        result,
        CommentFindingsReported.make({
          count: 2,
          message: 'comments: 2 problems in 1 of 2 files, listed above; `npm run -s comments -- --fix <files>` settles 1 of them.',
        }),
      );
    });
  });

  it.effect('says so where the files it is given have nothing wrong, and where none of them is a source', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;
      yield* stage(['comments', 'Source/Perihelion/Beats.h']).pipe(inStage(root));
      yield* stage(['comments', 'Source/Perihelion/Sample.tsv']).pipe(inStage(root));

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['comments: nothing wrong in 1 file', 'comments: none of the files is C++, C# or HLSL']);
    });
  });

  it.effect('--fix lays out the comments of the files and folders it is given, names each file it changed, and reports what is left', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* carelessStage;
      const result = yield* stage(['comments', '--fix', 'Source']).pipe(inStage(root), Effect.result);
      const printed = yield* TestConsole.logLines;
      const header = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Bars.h'));
      const shader = yield* fileSystem.readFileString(path.join(root, 'Shaders/Bars.ush'));

      assert.deepStrictEqual(printed, ['fixed Source/Perihelion/Bars.h', `Source/Perihelion/Bars.h:6 ${UNDOCUMENTED}`]);
      assert.strictEqual(header, LAID_OUT);
      assert.strictEqual(shader, CARELESS);
      assertFailure(
        result,
        CommentFindingsReported.make({
          count: 1,
          message: 'comments: 1 problem in 1 of 3 files, listed above.',
        }),
      );
    });
  });

  it.effect('fails without writing where --fix is given no file, or a file it is given is not there', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;
      const unnamed = yield* stage(['comments', '--fix']).pipe(inStage(root), Effect.result);
      const missing = yield* stage(['comments', '--fix', 'Source/Perihelion/Bars.h', 'Source/Gone.h']).pipe(inStage(root), Effect.result);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const header = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Bars.h'));

      assertFailure(
        unnamed,
        CommentFilesUnnamed.make({
          message: 'comments: name the files --fix writes, or the folders for all of them: `npm run -s comments -- --fix Source Shaders`.',
        }),
      );
      assertFailure(
        missing,
        CommentSourcesMissing.make({
          message: "comments: no such file: Source/Gone.h. Name files from the stage's folder or the repository's; `git diff --name-only --diff-filter=d` leaves deleted ones out.",
          names: ['Source/Gone.h'],
        }),
      );
      assert.strictEqual(header, CARELESS);
    });
  });

  it.effect('--fix leaves a file as clang-format lays it out, the blocks it writes included', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const workspace = yield* packageRoot(import.meta.dirname);
      const style = yield* fileSystem.readFileString(path.join(workspace, '.clang-format'));

      const root = yield* temporaryDirectory({
        '.clang-format': style,
        'Source/Beats.h': unindent`
          namespace Perihelion
          {
          \t/** ${String.repeat('How a cue lands on the beat that ends its bar. ', 6)}*/
          \tenum class ECue : uint8
          \t{
          \t\t/** On the beat. */
          \t\tHard,

          \t\t// Off the beat.
          \t\tSoft UMETA(DisplayName = "Soft"),
          \t};
          }

        `,
      });

      yield* checkSources(root);
      yield* stage(['comments', '--fix', 'Source']).pipe(inStage(root));
      yield* checkSources(root);
    });
  });
});
