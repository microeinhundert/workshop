import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { git } from '@microeinhundert/git/testing';
import { printedBy, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { CommentFindingsReported } from '#src/features/comments/model/comment-failures.ts';
import { SourceGitUnanswered } from '#src/features/sources/model/source-failures.ts';
import { CARELESS, DOCUMENTED, runComments, stageRepository } from '#tests/helpers/careless-stage.ts';

/**
 * {@link CARELESS} with a constant more, whose comment is on one line.
 */
const CHANGED = `${CARELESS}\n/** The acts of the show. */\nconstexpr int32 Acts = 6;\n`;

/**
 * What the check says of the comment {@link CHANGED} adds.
 */
const ADDED = 'doc-form: a doc comment on one line, or beside its opener or closer: write a block, `/**`, ` * …` and ` */` on lines of their own. (--fix)';

/**
 * What the check says to do where git cannot tell what has changed since a commit.
 */
const NEXT_STEP = 'Name a commit this checkout has, and fetch it first where it is on a remote alone.';

/**
 * A stage whose last commit changed `Source/Bars.h`, with a change of
 * `Source/Beats.h` git has not taken yet and a shader it does not know.
 */
const changedStage = Effect.gen(function* () {
  const root = yield* stageRepository({
    'Shaders/Beats.ush': DOCUMENTED,
    'Source/Bars.h': CARELESS,
    'Source/Beats.h': CARELESS,
    'Source/Untouched.h': CARELESS,
  });

  yield* writeFiles(root, {
    'Source/Bars.h': CHANGED,
  });
  yield* git(root, ['commit', '--quiet', '--all', '--message', 'Acts']);
  yield* writeFiles(root, {
    'Shaders/New.ush': CARELESS,
    'Source/Beats.h': CHANGED,
  });

  return root;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Comments command on the lines changed since a commit', (it) => {
  it.effect('reports what is wrong on the lines changed since the commit, committed or not, and in a file git does not know yet, and nothing of the lines before', () => {
    return Effect.gen(function* () {
      const root = yield* changedStage;
      const { logLines, value: result } = yield* printedBy(runComments(root, ['--since', 'HEAD~1']));

      assert.deepStrictEqual(logLines, [`Shaders/New.ush:1 ${ADDED}`, 'Shaders/New.ush:4 missing-doc: `Bars` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.', `Source/Bars.h:6 ${ADDED}`, `Source/Beats.h:6 ${ADDED}`]);
      assertFailure(
        result,
        CommentFindingsReported.make({
          count: 4,
          message: 'comments: 4 problems in 3 of 3 files, listed above; `npm run -s comments -- --fix --since HEAD~1` settles 3 of them.',
        }),
      );
    });
  });

  it.effect('reports what is wrong on the changed lines of a file named alone', () => {
    return Effect.gen(function* () {
      const root = yield* changedStage;
      const { logLines, value: result } = yield* printedBy(runComments(root, ['--since', 'HEAD~1', 'Source/Beats.h']));

      assert.deepStrictEqual(logLines, [`Source/Beats.h:6 ${ADDED}`]);
      assertFailure(
        result,
        CommentFindingsReported.make({
          count: 1,
          message: 'comments: 1 problem in 1 of 1 file, listed above; `npm run -s comments -- --fix --since HEAD~1` settles 1 of them.',
        }),
      );
    });
  });

  it.effect('--fix lays out the comments that are wrong on changed lines, one changed in part as a whole, and none beside them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const wide = String.repeat('the light that falls on the haze and ', 4);
      const before = `/**\n * The beats.\n * ${wide}\n */\nconstexpr int32 Beats = 4;\n\n/** The bars. */\nconstexpr int32 Bars = 8;\n`;
      const after = `/**\n * The beats.\n * ${wide}more\n */\nconstexpr int32 Beats = 4;\n\n/** The bars. */\nconstexpr int32 Bars = 9;\n\n/** The acts. */\nconstexpr int32 Acts = 6;\n`;

      const root = yield* stageRepository({
        'Shaders/Beats.ush': DOCUMENTED,
        'Source/Bars.h': before,
      });

      yield* writeFiles(root, {
        'Source/Bars.h': after,
      });

      const { logLines, value: result } = yield* printedBy(runComments(root, ['--fix', '--since', 'HEAD']));
      const text = yield* fileSystem.readFileString(path.join(root, 'Source/Bars.h'));

      const half = String.trimEnd(String.repeat('the light that falls on the haze and ', 2));

      assert.strictEqual(text, `/**\n * The beats. ${String.slice(half, 0, -4)}\n * and ${half} more\n */\nconstexpr int32 Beats = 4;\n\n/** The bars. */\nconstexpr int32 Bars = 9;\n\n/**\n * The acts.\n */\nconstexpr int32 Acts = 6;\n`);
      assert.deepStrictEqual(logLines, ['fixed Source/Bars.h', 'comments: nothing wrong in 1 file']);
      assertSuccess(result, undefined);
    });
  });

  it.effect('--fix writes a doc comment as a block again whose last line alone has changed, where that took its closer in', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* stageRepository({
        'Shaders/Beats.ush': DOCUMENTED,
        'Source/Beats.h': DOCUMENTED,
      });

      yield* writeFiles(root, {
        'Source/Beats.h': '/**\n * The beats of a bar. */\nconstexpr int32 Beats = 4;\n',
      });

      const { value: result } = yield* printedBy(runComments(root, ['--fix', '--since', 'HEAD']));
      const text = yield* fileSystem.readFileString(path.join(root, 'Source/Beats.h'));

      assertSuccess(result, undefined);
      assert.strictEqual(text, DOCUMENTED);
    });
  });

  it.effect('lists what is wrong by the lines it is told at, where a comment is wide before and on the lines changed', () => {
    return Effect.gen(function* () {
      const wide = String.repeat('the light that falls on the haze and ', 4);
      const before = `/**\n * The beats.\n * ${wide}\n * the bars\n * ${wide}\n */\nconstexpr int32 Beats = 4;\n`;
      const after = `/**\n * The beats.\n * ${wide}\n * TODO the bars\n * ${wide}more\n */\nconstexpr int32 Beats = 4;\n`;

      const root = yield* stageRepository({
        'Shaders/Beats.ush': DOCUMENTED,
        'Source/Bars.h': before,
      });

      yield* writeFiles(root, {
        'Source/Bars.h': after,
      });

      const { logText } = yield* printedBy(runComments(root, ['--since', 'HEAD']));

      const places = Array.map(String.split(logText, '\n'), (line) => {
        return pipe(line, String.split(': '), Array.headNonEmpty);
      });

      assert.deepStrictEqual(places, ['Source/Bars.h:4 history', 'Source/Bars.h:5 comment-width']);
    });
  });

  it.effect('takes a base that starts with a dash for a commit there is none of, never for an option of git', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        'Source/Bars.h': CARELESS,
      });

      const answer = yield* runComments(root, ['--since=--independent', 'Source/Bars.h']);
      const refused = yield* Effect.flip(Effect.fromResult(answer));

      assert.instanceOf(refused, SourceGitUnanswered);
      assert.include(refused.message, '--independent');
      assert.include(refused.message, NEXT_STEP);
    });
  });

  it.effect('passes where nothing has changed since the commit, and fails in the words of git where there is no such commit', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        'Shaders/Beats.ush': DOCUMENTED,
        'Source/Bars.h': CARELESS,
      });

      const { logLines, value: unchanged } = yield* printedBy(runComments(root, ['--since', 'HEAD']));
      const answer = yield* runComments(root, ['--since', 'nowhere']);
      const unknown = yield* Effect.flip(Effect.fromResult(answer));

      assertSuccess(unchanged, undefined);
      assert.deepStrictEqual(logLines, ['comments: no C++, C# or HLSL of Source/ or Shaders/ has changed since HEAD']);
      assert.instanceOf(unknown, SourceGitUnanswered);
      assert.include(unknown.message, 'nowhere');
      assert.include(unknown.message, NEXT_STEP);
    });
  });

  it.effect('fails where the name of a changed file is one git quotes, whose lines it cannot tell', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        'Shaders/Beats.ush': DOCUMENTED,
        'Source/A"B.h': CARELESS,
        'Source/Bars.h': CARELESS,
      });

      yield* writeFiles(root, {
        'Source/A"B.h': CHANGED,
        'Source/Bars.h': CHANGED,
      });

      const answer = yield* runComments(root, ['--since', 'HEAD']);
      const refused = yield* Effect.flip(Effect.fromResult(answer));

      assert.instanceOf(refused, SourceGitUnanswered);
      assert.strictEqual(refused.message, 'git quotes the name of a changed file, `+++ "b/Source/A\\"B.h"`, so which of its lines have changed cannot be told. Give it a name without quotes, backslashes and control characters.');
    });
  });
});
