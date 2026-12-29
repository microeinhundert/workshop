import { Array, HashMap, Option, String } from 'effect';

import { mayAssignHidden } from '#src/features/invocation/model/arithmetic-targets.ts';
import { forgetful } from '#src/features/invocation/model/possible-shells.ts';
import { lostShell, type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import { assigningArithmetic } from '#src/features/invocation/model/variable-changes.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Command } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The variable that holds the characters bash splits an unquoted expansion at.
 */
export const SEPARATORS = 'IFS';

/**
 * The variables a line starts with a value of: the home folder, and the separators, which every shell sets to a space,
 * a tab and a newline as it starts, whatever its environment says. A shell holds neither until the line may have
 * changed it.
 */
const STARTING_VARIABLES = ['HOME', SEPARATORS];

/**
 * The shell with the given variables unknown.
 */
export const withoutValues = (shell: Shell, names: readonly string[]) => {
  return Array.reduce(names, shell, (current, name) => {
    return withVariable(current, name, Option.none());
  });
};

/**
 * The shell with every variable unknown, those the line started with too.
 */
export const withoutAnyValue = (shell: Shell) => {
  return withoutValues(forgetful(shell), STARTING_VARIABLES);
};

/**
 * The shell with nothing known of what the line did to it, nor of what it started with: in no folder, with every
 * variable unknown. It keeps the functions of the line, whose calls leave another like it.
 */
export const unknownShell = (shell: Shell) => {
  return withoutAnyValue(lostShell(shell));
};

/**
 * The shell another shell starts as in a folder: nothing is known of its variables but the separators.
 */
export const startedShell = (shell: Shell, folder: Option.Option<string>): Shell => {
  const unknown = unknownShell(shell);

  return {
    ...unknown,
    cwd: folder,
    stack: [],
    variables: HashMap.remove(unknown.variables, SEPARATORS),
  };
};

/**
 * The shell after a command whose arithmetic may have set variables: those of the line are unknown, since arithmetic
 * reads names out of values too, and those it started with where the arithmetic names them, or may
 * (`mayAssignHidden`).
 */
export const afterArithmetic = (shell: Shell, command: Command) => {
  const texts = assigningArithmetic(command);

  if (Array.isReadonlyArrayEmpty(texts)) {
    return shell;
  }

  if (Array.some(texts, mayAssignHidden)) {
    return withoutAnyValue(shell);
  }

  const named = Array.filter(STARTING_VARIABLES, (name) => {
    return Array.some(texts, String.includes(name));
  });

  return withoutValues(forgetful(shell), named);
};

/**
 * The characters the line made bash split an unquoted expansion at: none known where it may have set them out of sight,
 * and no character where it left them as they were, or removed them, which gives the usual ones back.
 */
export const separatorsOf = ({ variables }: Shell, lookup: VariableLookup) => {
  if (!HashMap.has(variables, SEPARATORS)) {
    return Option.some('');
  }

  return lookup(SEPARATORS);
};
