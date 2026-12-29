import { answering } from '@microeinhundert/effect-kit';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Option, pipe, Stdio, Stream, String } from 'effect';
import { Command, Flag } from 'effect/cli';

import { checkSubject } from '#src/features/commits/lib/subject-check.ts';

/**
 * The subject on standard input: its first line, without the spaces at its end, and empty where nothing came. It reads
 * to the end, so that whoever writes a longer text meets no closed pipe.
 */
const subjectInput = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;
  const lines = yield* stdio.stdin.pipe(Stream.decodeText, Stream.splitLines, Stream.runCollect);

  return pipe(Array.head(lines), Option.getOrElse(Function.constant('')), String.trimEnd);
});

/**
 * `repository-checks commit-subject [--title]`: checks the subject on the first line of standard input, a commit's
 * or with `--title` a pull request's, against Conventional Commits with the scopes of the repository the working
 * directory lies in. The text comes on standard input alone, so that no shell reads it as part of a command line.
 */
export const commitSubjectCommand = Command.make(
  'commit-subject',
  {
    isTitle: Flag.Boolean('title').pipe(Flag.withDefault(false), Flag.withDescription("Check a pull request's title, which refuses the forms git writes itself (a merge, a revert, a fixup)")),
  },
  Effect.fn('commitSubjectCommand')(function* ({ isTitle }) {
    const root = yield* workspaceRoot('.');
    const subject = yield* subjectInput;

    yield* checkSubject(subject, {
      kind: isTitle ? 'title' : 'commit',
      root,
    });
  }, answering),
).pipe(Command.withDescription('Check the subject on the first line of standard input against Conventional Commits: exits with 0 where it follows them, 65 where it does not and another code where it could not be checked'));
