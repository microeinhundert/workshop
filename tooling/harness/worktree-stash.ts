// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says.

import { DecisionSchema, type HookInput } from '@microeinhundert/harness-kit';
import { Array, Effect, Option, pipe, String } from '@microeinhundert/harness-kit/effect';

import { ALLOW, BLANK, COMMAND_START, commandLine, READ_LIMIT } from './bash-calls.ts';
import { printed } from './program-output.ts';

/**
 * Git's own options in front of its subcommand, each with the word behind it where that is its value, as a pattern's
 * source.
 */
const GIT_OPTIONS = `(?:${BLANK}+-[^\\s;&|]+(?:${BLANK}+[^\\s;&|-][^\\s;&|]*)?)*?`;

/**
 * The `stash` subcommand in every form but the four that leave the stash as it is (`list`, `show`, `apply`, `create`),
 * as a pattern's source. So a form git adds later is refused until it is listed here.
 */
const STASH_CHANGE = `stash(?!${BLANK}+(?:list|show|apply|create)\\b)(?=[\\s;&|)]|$)`;

/**
 * The line up to its first command that changes the stash.
 */
const STASHES = new RegExp(`^[\\s\\S]*?${COMMAND_START}git${GIT_OPTIONS}${BLANK}+${STASH_CHANGE}`, 'u');

/**
 * The folders that decide where such a command runs, each a match, in the line up to it: the folder of every `cd` and
 * `pushd` in front of it, and the one each `-C` of the command itself names (a `-C` with no command's end after it).
 */
const STASH_FOLDERS = new RegExp(`(?<=(?:${COMMAND_START}(?:cd|pushd)|${BLANK}(?=-C[^\\n;&|]*$)-C)${BLANK}+["']?)[^\\s;&|"']+`, 'gu');

/**
 * The refusal of a stash in a linked worktree, with the two ways on.
 */
const STASH_REFUSAL = DecisionSchema.cases.Deny.make({
  fix: 'Shelve the work as a commit on a scratch branch (`git switch -c <branch>-shelf`, commit, switch back), and take an entry back with `git stash apply <hash>`, which keeps it.',
  reason: 'Every worktree of the repository shares one stash, so an entry made here is the next one another agent pops, and a pop here takes whichever entry is on top.',
});

/**
 * What git answers in a linked worktree when asked for its git dir and the repository's common one: two absolute
 * folders, one per line, that differ.
 */
const LINKED_WORKTREE = /^(\/[^\n]*)\n(?!\1$)\/[^\n]*$/u;

/**
 * Whether git runs in a linked worktree when moved through folders, each named from the one before, as `git -C`
 * reads them in a row. False where git answers anything else: in the main checkout, outside a repository, for a folder
 * that is not there, and from a git older than 2.31, which does not know `--path-format`. It fails where git cannot be
 * started.
 */
const isLinkedWorktree = (folders: readonly string[]) => {
  // oxlint-disable-next-line house/no-raw-git-command -- the kit's own Effect only, as `printed` says.
  return Effect.map(printed('git', ['-C', ...Array.intersperse(folders, '-C'), 'rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']), (text) => {
    return LINKED_WORKTREE.test(text);
  });
};

/**
 * Refuses a Bash command that changes the stash in a linked worktree (AGENTS.md, "Shelving work"): the folder the call
 * runs in, moved on through each `cd` in front of the command and each `-C` of it. In the main checkout, and where git
 * does not say (a folder written with `~` or a variable among them), the call passes, as every other call does; a git
 * that cannot be started is the Policy's own failure, which the kit reports and lets pass.
 */
export const worktreeStashDecision = Effect.fnUntraced(function* (input: HookInput) {
  const stash = Option.flatMap(commandLine(input, READ_LIMIT), String.match(STASHES));

  if (Option.isNone(stash)) {
    return ALLOW;
  }

  const folders = pipe(stash.value[0], String.match(STASH_FOLDERS), Option.getOrElse(Array.empty<string>));

  if (yield* isLinkedWorktree([input.cwd, ...folders])) {
    return STASH_REFUSAL;
  }

  return ALLOW;
});
