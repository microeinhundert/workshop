import { Array, Option } from 'effect';

import { forgetful } from '#src/features/invocation/model/possible-shells.ts';
import { lostShell, type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';

/**
 * The variables a line starts with a value of: the home folder alone.
 */
const STARTING_VARIABLES = ['HOME'];

/**
 * The shell with the given variables unknown.
 */
export const withoutValues = (shell: Shell, names: readonly string[]) => {
  return Array.reduce(names, shell, (current, name) => {
    return withVariable(current, name, Option.none());
  });
};

/**
 * The shell with nothing known of what the line did to it, nor of what it started with: in no folder, with every
 * variable unknown. It keeps the functions of the line, whose calls leave another like it.
 */
export const unknownShell = (shell: Shell) => {
  return withoutValues(forgetful(lostShell(shell)), STARTING_VARIABLES);
};
