import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { printedBy } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { checkComments } from '#src/features/comments/lib/comment-check.ts';
import { CommentFilesUnnamed, CommentFindingsReported } from '#src/features/comments/model/comment-failures.ts';
import { checkSources } from '#src/features/source-format/lib/source-format.ts';
import { SourcesMissing } from '#src/features/sources/model/source-failures.ts';
import { CARELESS, carelessStage, DOCUMENTED, LAID_OUT, ONE_LINE, runComments, stageRepository, UNDOCUMENTED } from '#tests/helpers/careless-stage.ts';
import { stageStyle } from '#tests/helpers/laid-out-project.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Comments command', (it) => {
  it.effect('fails on the layout of the comments in Source/ and Shaders/, and lists nothing else', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;
      const result = yield* runComments(root, []);
      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`Shaders/Bars.ush:1 ${ONE_LINE}`, `Source/Perihelion/Bars.h:1 ${ONE_LINE}`]);
      assertFailure(
        result,
        CommentFindingsReported.make({
          count: 2,
          message: 'comments: 2 problems in 2 of 4 files, listed above; `npm run -s comments -- --fix <files>` settles 2 of them.',
        }),
      );
    });
  });

  it.effect('passes where the layout in Source/ and Shaders/ holds, and names the command for the other rules without a word of a problem', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;

      yield* Effect.result(runComments(root, ['--fix', 'Source', 'Shaders']));

      const { logLines, value } = yield* printedBy(runComments(root, []));

      assertSuccess(value, undefined);
      assert.deepStrictEqual(logLines, ['comments: every comment of the 4 files of Source/ and Shaders/ is laid out as it should be. What the other rules find is not part of this check: `npm run -s comments -- Source Shaders` lists it.']);
    });
  });

  it.effect('fails on a file it cannot read on, whose comments it cannot say are laid out right, though the layout of the others holds', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* carelessStage;

      yield* Effect.result(runComments(root, ['--fix', 'Source', 'Shaders']));
      yield* fileSystem.writeFileString(path.join(root, 'Shaders', 'Open.ush'), 'float Level()\n{\n');

      const { logLines, value } = yield* printedBy(runComments(root, []));

      assertFailure(
        value,
        CommentFindingsReported.make({
          count: 1,
          message: 'comments: 1 problem in 1 of 5 files, listed above.',
        }),
      );
      assert.deepStrictEqual(logLines, ['Shaders/Open.ush:2 unreadable: this bracket has no pair, so what lies below it is not checked: let both branches of an `#if` open and close what they open.']);
    });
  });

  it.effect('fails on the same source, listing every problem, where the whole source is held to the rules', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;

      const result = yield* checkComments({
        names: [],
        root,
        shouldFailOnWholeSource: true,
        shouldFix: false,
        since: Option.none(),
      }).pipe(hermeticGit, Effect.result);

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
      const result = yield* runComments(root, ['Source/Perihelion/Beats.h', 'apps/stage/Source/Perihelion/Bars.h', 'Source/Perihelion/Sample.tsv', 'docs/gone.md']);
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
      yield* runComments(root, ['Source/Perihelion/Beats.h']);
      yield* runComments(root, ['Source/Perihelion/Sample.tsv']);

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, ['comments: nothing wrong in 1 file', 'comments: none of the files is C++, C# or HLSL of Source/ or Shaders/']);
    });
  });

  it.effect('--fix lays out the comments of the files and folders it is given, names each file it changed, and reports what is left', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* carelessStage;
      const result = yield* runComments(root, ['--fix', 'Source']);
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
      const unnamed = yield* runComments(root, ['--fix']);
      const missing = yield* runComments(root, ['--fix', 'Source/Perihelion/Bars.h', 'Source/Gone.h']);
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
        SourcesMissing.make({
          message: "no such file: Source/Gone.h. Name files from the stage's folder or the repository's; `git diff --name-only --diff-filter=d` leaves deleted ones out.",
          names: ['Source/Gone.h'],
        }),
      );
      assert.strictEqual(header, CARELESS);
    });
  });

  it.effect('fails on a file it is given below what has become a file, as on any that is not there', () => {
    return Effect.gen(function* () {
      const root = yield* carelessStage;
      const below = yield* runComments(root, ['Source/Perihelion/Bars.h/Gone.h']);

      assertFailure(
        below,
        SourcesMissing.make({
          message: "no such file: Source/Perihelion/Bars.h/Gone.h. Name files from the stage's folder or the repository's; `git diff --name-only --diff-filter=d` leaves deleted ones out.",
          names: ['Source/Perihelion/Bars.h/Gone.h'],
        }),
      );
    });
  });

  it.effect('fails on the whole source where one of its folders is not there, and names the folder', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        'Source/Beats.h': DOCUMENTED,
      });

      const whole = yield* runComments(root, []);

      assertFailure(
        whole,
        SourcesMissing.make({
          message: 'no folder Shaders/ in the stage, which keeps its sources in Shaders/ and Source/: run it in a whole checkout.',
          names: ['Shaders'],
        }),
      );
    });
  });

  it.effect('--fix leaves a file as clang-format lays it out, the blocks it writes included', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        '.clang-format': yield* stageStyle,
        'Shaders/Beats.ush': DOCUMENTED,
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
      yield* runComments(root, ['--fix', 'Source']);
      yield* checkSources(root);
    }).pipe(hermeticGit);
  });
});
