import { Function, Option, pipe } from 'effect';

import { shellAfterUnset } from '#src/features/invocation/model/current-shell.ts';
import { type BuiltinCall, shellAfterDeclaration, shellAfterSet } from '#src/features/invocation/model/declarations.ts';
import { changeDirectory, type Shell } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';

/**
 * The shell after a builtin that changes it in place: without the functions an `unset -f` removes, moved by `cd`,
 * `pushd` or `popd`, with the variables and exports of `export`, `declare` and the like, or handing everything to a
 * child shell after `set -a`; as it was after any other command.
 */
export const shellAfterBuiltin = (shell: Shell, lookup: VariableLookup, call: BuiltinCall): Shell => {
  return pipe(
    shellAfterUnset(shell, call),
    Option.orElse(() => {
      return changeDirectory(shell, lookup, call);
    }),
    Option.orElse(() => {
      return shellAfterDeclaration(shell, lookup, call);
    }),
    Option.orElse(() => {
      return shellAfterSet(shell, call);
    }),
    Option.getOrElse(Function.constant(shell)),
  );
};
