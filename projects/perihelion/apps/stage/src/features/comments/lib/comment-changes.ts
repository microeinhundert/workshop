import { gitStdout, mergeBase } from '@microeinhundert/git';
import { Array, Effect, HashMap, Option, pipe, String, Tuple } from 'effect';

import { askGit, GIT_DEADLINE } from '#src/features/comments/lib/comment-git.ts';
import { SOURCE_FOLDERS } from '#src/features/comments/lib/comment-sources.ts';
import { changedLinesIn, type LineRange } from '#src/features/comments/model/changed-lines.ts';
import { CommentGitUnanswered } from '#src/features/comments/model/comment-failures.ts';

/**
 * The lines of files that have changed, by the file's path from the stage's folder.
 */
export type Changes = HashMap.HashMap<string, readonly LineRange[]>;

/**
 * What to do where git does not know the commit to look back to.
 */
const NEEDS_COMMIT = 'Name a commit this checkout has, and fetch it first where it is on a remote alone.';

/**
 * Every line of a file.
 */
const WHOLE_FILE: readonly LineRange[] = [
  {
    first: 1,
    last: Infinity,
  },
];

/**
 * The question git answers with the lines changed since a commit: without context, under fixed prefixes, and free of
 * what a person's configuration does to a difference.
 */
const differenceSince = (commit: string) => {
  return ['-c', 'core.quotePath=false', 'diff', '--unified=0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', '--find-renames', '--src-prefix=a/', '--dst-prefix=b/', '--relative', commit, '--', ...SOURCE_FOLDERS];
};

/**
 * The files of the source folders that git does not know yet and does not ignore.
 */
const newFiles = Effect.fnUntraced(function* (root: string) {
  const listed = yield* gitStdout(root, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...SOURCE_FOLDERS], GIT_DEADLINE).pipe(askGit());

  return pipe(listed, String.split('\0'), Array.filter(String.isNonEmpty));
});

/**
 * The changes of a difference, each under the path of its file; a failure where git quotes a name, which is then none.
 */
const namedByGit = (changes: Changes) => {
  const quoted = Array.findFirst(HashMap.keys(changes), String.startsWith('"'));

  return Option.match(quoted, {
    onNone: () => {
      return Effect.succeed(changes);
    },
    onSome: (name) => {
      return CommentGitUnanswered.make({
        message: `comments: git quotes the name of a changed file, \`+++ ${name}\`, so which of its lines have changed cannot be told. Give it a name without quotes, backslashes and control characters.`,
      });
    },
  });
};

/**
 * The lines of `Source/` and `Shaders/` changed since a commit, or since the one it shares with `HEAD` where its branch
 * went on: committed since, staged, or in the working copy alone, and every line of a file git does not know yet. Fails
 * with `CommentGitUnanswered` where git knows no such commit, or none the two share, and where it quotes the name of a
 * changed file.
 */
export const changesSince = Effect.fn('changesSince')(function* (root: string, base: string) {
  const shared = yield* mergeBase(root, base, GIT_DEADLINE).pipe(askGit(Option.some(NEEDS_COMMIT)));

  if (Option.isNone(shared)) {
    return yield* CommentGitUnanswered.make({
      message: `comments: ${base} and HEAD share no commit, so git cannot tell what has changed since it. ${NEEDS_COMMIT}`,
    });
  }

  const difference = yield* gitStdout(root, differenceSince(shared.value), GIT_DEADLINE).pipe(askGit());
  const changed = yield* namedByGit(changedLinesIn(difference));
  const files = yield* newFiles(root);

  const whole = Array.map(files, (file) => {
    return Tuple.make(file, WHOLE_FILE);
  });

  const changes: Changes = HashMap.union(changed, HashMap.fromIterable(whole));

  return changes;
});
