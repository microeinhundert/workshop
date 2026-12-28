import { argumentGrammar, optionsNamed, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, Record } from 'effect';

import { gitCommandFolder } from '#src/shared/model/git-commands.ts';
import { type GitInvocation, gitInvocation } from '#src/shared/model/git-invocation.ts';
import type { ScreenedCommand } from '#src/shared/model/screened-commands.ts';

/**
 * How the arguments of `git mv` read: none of its options takes a value, and short ones may stand in a cluster.
 */
const MOVE_GRAMMAR = argumentGrammar([], {
  clusters: true,
});

/**
 * The options of `git mv` that have it only say what it would move.
 */
const DRY_RUN = ['-n', '--dry-run'];

/**
 * The global options and the variables that give git a repository or a working tree, in place of the ones around its
 * folder.
 */
const PLACED_REPOSITORY = {
  options: ['--git-dir', '--work-tree'],
  variables: ['GIT_DIR', 'GIT_WORK_TREE'],
};

/**
 * Whether a git command is given its repository or its working tree ({@link PLACED_REPOSITORY}): whether git then reads
 * a relative path from its folder or from the tree's root hangs on where the folder lies.
 */
const isPlaced = ({ environment }: ScreenedCommand, { options }: GitInvocation) => {
  if (Array.isReadonlyArrayNonEmpty(optionsNamed(options, PLACED_REPOSITORY.options))) {
    return true;
  }

  return Array.some(PLACED_REPOSITORY.variables, (variable) => {
    return Record.has(environment, variable);
  });
};

/**
 * What `git mv` takes and where it puts it, as the given arguments of a git command write them, with the folder that
 * relative ones are read from, none where the line does not tell it; none for any other git command, and for one that
 * only says what it would move.
 */
export const gitMove = (command: ScreenedCommand, args: readonly string[]) => {
  const invocation = gitInvocation(args);
  const { operands, options } = readArguments(invocation.args, MOVE_GRAMMAR);

  if (!Option.contains(invocation.subcommand, 'mv') || Array.isReadonlyArrayNonEmpty(optionsNamed(options, DRY_RUN))) {
    return Option.none();
  }

  return Option.some({
    cwd: isPlaced(command, invocation) ? Option.none<string>() : gitCommandFolder(command),
    folder: Array.last(operands),
    sources: Array.dropRight(operands, 1),
  });
};
