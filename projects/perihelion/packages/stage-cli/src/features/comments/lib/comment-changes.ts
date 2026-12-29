import { gitStdout } from '@microeinhundert/git';
import { Array, Effect, HashMap, Option, String, Tuple } from 'effect';

import { changedLinesIn, type LineRange } from '#src/features/comments/model/changed-lines.ts';
import { SOURCE_FOLDERS } from '#src/features/sources/lib/named-sources.ts';
import { askGit, GIT_DEADLINE, newFiles, sharedCommit } from '#src/features/sources/lib/source-git.ts';
import { SourceGitUnanswered } from '#src/features/sources/model/source-failures.ts';

/**
 * The lines of files that have changed, by the file's path from the stage's folder.
 */
export type Changes = HashMap.HashMap<string, readonly LineRange[]>;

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
 * The question git answers with the lines changed since a commit: without context,
 * under fixed prefixes, and free of what a person's configuration does to a difference.
 */
const differenceSince = (commit: string) => {
  return ['-c', 'core.quotePath=false', 'diff', '--unified=0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', '--find-renames', '--src-prefix=a/', '--dst-prefix=b/', '--relative', commit, '--', ...SOURCE_FOLDERS];
};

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
      return SourceGitUnanswered.make({
        message: `git quotes the name of a changed file, \`+++ ${name}\`, so which of its lines have changed cannot be told. Give it a name without quotes, backslashes and control characters.`,
      });
    },
  });
};

/**
 * The lines of `Source/` and `Shaders/` changed since a commit, or since the one it shares
 * with `HEAD` where its branch went on: committed since, staged, or in the working copy alone,
 * and every line of a file git does not know yet. Fails with `SourceGitUnanswered` where git
 * knows no such commit, or none the two share, and where it quotes the name of a changed file.
 */
export const changesSince = Effect.fn('changesSince')(function* (root: string, base: string) {
  const shared = yield* sharedCommit(root, base);
  const difference = yield* gitStdout(root, differenceSince(shared), GIT_DEADLINE).pipe(askGit());
  const changed = yield* namedByGit(changedLinesIn(difference));
  const files = yield* newFiles(root, SOURCE_FOLDERS);

  const whole = Array.map(files, (file) => {
    return Tuple.make(file, WHOLE_FILE);
  });

  const changes: Changes = HashMap.union(changed, HashMap.fromIterable(whole));

  return changes;
});
