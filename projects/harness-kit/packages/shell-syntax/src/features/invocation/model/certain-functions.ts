import { Array, HashSet, pipe, Schema, Struct } from 'effect';

import { unknownShell } from '#src/features/invocation/model/certain-shells.ts';
import type { Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, withoutFunctions } from '#src/features/invocation/model/shell-state.ts';
import { affordsDefinition } from '#src/features/invocation/model/walk-costs.ts';
import { walkApart } from '#src/features/invocation/model/walk.ts';
import { FunctionDefinition, type Script } from '#src/features/syntax/model/syntax-tree.ts';
import { allPipelines } from '#src/features/syntax/model/traverse.ts';

/**
 * Whether a command of a script defines a function.
 */
const isDefinition = Schema.is(FunctionDefinition);

/**
 * The names of the functions a script defines, in the scripts it nests too.
 */
const definedNames = (script: Script) => {
  return pipe(
    allPipelines(script),
    Array.flatMap(({ commands }) => {
      return Array.filter(commands, isDefinition);
    }),
    Array.map(Struct.get('name')),
  );
};

/**
 * The shells after a function definition of which only what is certain is known: its body is walked once, from a shell
 * that knows nothing, since nothing says where it is called; and its name, and those its body defines, are noted among
 * the movers of each shell, so that nothing is known after a call.
 */
export const afterCertainDefinition = ({ body, name }: FunctionDefinition, shells: readonly Shell[], walk: Walk) => {
  walkApart(walk, [body], Array.map(Array.take(shells, 1), unknownShell));

  if (!affordsDefinition(walk, shells)) {
    return shells;
  }

  const names = HashSet.fromIterable([name, ...definedNames(body)]);

  return Array.map(shells, (shell) => {
    return {
      ...shell,
      movers: [...withoutFunctions(shell, names).movers, ...names],
    };
  });
};
