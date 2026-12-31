import { Effect, type Option } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { pathArgument } from '#src/app/cli/schema-flag.ts';
import { checkComments } from '#src/features/comments/lib/comment-check.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * Whether the check of the whole source, which `fmt:source:check` runs, fails on
 * all that it finds, as a check of named files does, or on the layout alone.
 */
const SHOULD_FAIL_ON_WHOLE_SOURCE = false;

/**
 * What `comments` is given.
 */
interface CommentsInput {
  readonly names: readonly string[];
  readonly shouldFix: boolean;
  readonly since: Option.Option<string>;
}

/**
 * Checks the comments of the files named, or of the project's whole source.
 */
const comments = Effect.fn('comments')(function* ({ names, shouldFix, since }: CommentsInput) {
  const { root } = yield* StageProject;

  yield* checkComments({
    names,
    root,
    shouldFailOnWholeSource: SHOULD_FAIL_ON_WHOLE_SOURCE,
    shouldFix,
    since,
  });
});

/**
 * `comments`: holds the comments of the C++, C# and HLSL to the project's rules,
 * printing each problem as `file:line rule: what is wrong and what to write`.
 */
export const commentsCommand = Command.make(
  'comments',
  {
    names: pathArgument('file').pipe(
      Argument.withDescription(
        "A file or folder to check, from the stage's folder or the repository's, on whose problems it fails; a file in no language but C++, C# and HLSL is left out. Without one, Source/ and Shaders/ are checked: it fails on the layout of a comment, and counts what else is wrong",
      ),
      Argument.variadic(),
    ),
    shouldFix: Flag.Boolean('fix').pipe(
      Flag.withDefault(false),
      Flag.withDescription(
        'First lay out the comments of the files named, or changed with --since: doc comments as blocks and lines wrapped at the width; the rest is reported, with the reason where it is of the layout, as for C#, whose comments are written by hand',
      ),
    ),
    since: Flag.String('since').pipe(Flag.optional, Flag.withDescription('Check only the lines changed since this commit, committed or not, and with --fix lay out only the comments it finds wrong on them, each of them whole: what to run before a commit')),
  },
  comments,
).pipe(Command.withDescription('Check that every declaration has a doc comment, in the block form, and that comments keep the width and say what the code cannot'));
