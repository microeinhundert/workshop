import { Effect } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { checkComments } from '#src/features/comments/lib/comment-check.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * Whether the check of the whole source, which `fmt:source:check` runs, fails on what it finds: not while the source
 * from before the rules is not swept, so it counts it. The sweep sets this to `true`.
 */
const HOLDS_WHOLE_SOURCE = false;

/**
 * What `comments` is given.
 */
interface CommentsInput {
  readonly names: readonly string[];
  readonly shouldFix: boolean;
}

/**
 * Checks the comments of the files named, or of the project's whole source.
 */
const comments = Effect.fn('comments')(function* ({ names, shouldFix }: CommentsInput) {
  const { root } = yield* StageProject;

  yield* checkComments({
    holdsWholeSource: HOLDS_WHOLE_SOURCE,
    names,
    root,
    shouldFix,
  });
});

/**
 * `comments`: holds the comments of the C++, C# and HLSL to the project's rules, printing each problem as
 * `file:line rule: what is wrong and what to write`.
 */
export const commentsCommand = Command.make(
  'comments',
  {
    names: Argument.String('file').pipe(
      Argument.withDescription(
        "A file or folder to check, from the stage's folder or the repository's, on whose problems it fails; a file in no language but C++, C# and HLSL is left out. Without one, Source/ and Shaders/ are checked and what is wrong is counted",
      ),
      Argument.variadic(),
    ),
    shouldFix: Flag.Boolean('fix').pipe(Flag.withDefault(false), Flag.withDescription('First lay out the comments of the files named: doc comments as blocks and lines wrapped at the width; the rest is reported')),
  },
  comments,
).pipe(Command.withDescription('Check that every declaration has a doc comment, in the block form, and that comments keep the width and say what the code cannot'));
