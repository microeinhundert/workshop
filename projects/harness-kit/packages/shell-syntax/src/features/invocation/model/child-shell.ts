import { Array, HashMap, Record, Struct } from 'effect';

import type { Location } from '#src/features/invocation/model/invocation.ts';
import { assignVariables, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Assignment } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The shell a child shell (`sh -c`, a script fed to a shell) starts in, as bash starts one: the folder of its parent,
 * only the functions the parent exported (`export -f`), so that another name the parent knows as one that moves is a
 * program there, and only the variables the parent exported or took from the starting environment, which stay exported
 * when the line assigns them. A variable the child does not inherit reads from the starting environment, where the walk
 * finds no value, so a command that reads it runs where the walk cannot tell.
 */
export const childShell = (shell: Shell, location: Location): Shell => {
  if (shell.exportsAll) {
    return shell;
  }

  return {
    ...shell,
    movers: Array.intersection(shell.movers, shell.exportedFunctions),
    variables: HashMap.filter(shell.variables, (_value, name) => {
      return Array.contains(shell.exported, name) || Record.has(location.environment, name);
    }),
  };
};

/**
 * What a command hands its child shell beyond what the parent exported: its `NAME=value` prefixes, read in the parent.
 */
interface CommandPrefixes {
  readonly assignments: readonly Assignment[];
  readonly lookup: VariableLookup;
}

/**
 * The shell with the given variables (or functions, with `functions`) exported to the child shells it starts.
 */
export const exporting = (shell: Shell, names: readonly string[], { functions }: { readonly functions: boolean }): Shell => {
  if (functions) {
    return {
      ...shell,
      exportedFunctions: Array.union(shell.exportedFunctions, names),
    };
  }

  return {
    ...shell,
    exported: Array.union(shell.exported, names),
  };
};

/**
 * The shell a command's child shell starts in (`childShell`), with the `NAME=value` prefixes of the command, which bash
 * exports to it.
 */
export const commandChildShell = (shell: Shell, location: Location, { assignments, lookup }: CommandPrefixes): Shell => {
  const child = assignVariables(childShell(shell, location), lookup, assignments);

  return exporting(child, Array.map(assignments, Struct.get('name')), {
    functions: false,
  });
};

/**
 * The shell after `set -a` (`set -o allexport`) may have turned on: every variable and function it holds or defines is
 * handed to a child shell.
 */
export const exportingAll = (shell: Shell): Shell => {
  return {
    ...shell,
    exportsAll: true,
  };
};
