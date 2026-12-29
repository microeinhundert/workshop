import { Array, HashSet, Option, pipe, Schema, String } from 'effect';

import type { Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, withFunction } from '#src/features/invocation/model/shell-state.ts';
import { affordsDefinition } from '#src/features/invocation/model/walk-costs.ts';
import { walkApart } from '#src/features/invocation/model/walk.ts';
import { type FunctionDefinition, type Script, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { allPipelines } from '#src/features/syntax/model/traverse.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The commands that move the shell they run in, read by name: `cd`, `pushd`, `popd` and a script it sources.
 */
const MOVES = ['.', 'cd', 'popd', 'pushd', 'source'];

/**
 * The words in front of a command that run it in the same shell (`builtin cd`, `command cd`, `eval cd …`).
 */
const PASSING = ['builtin', 'command', 'eval'];

/**
 * Whether a command of a script is a simple one.
 */
const isSimpleCommand = Schema.is(SimpleCommand);

/**
 * The program a simple command runs in the shell it is in: its first word past `builtin`,
 * `command` and `eval`, read up to its first space (`eval 'cd /srv'` runs `cd`).
 */
const currentShellProgram = (command: SimpleCommand) => {
  return pipe(
    Array.findFirst(Array.map(command.words, wordText), (text) => {
      return !Array.contains(PASSING, text);
    }),
    Option.map((text) => {
      return pipe(text, String.trim, String.split(' '), Array.headNonEmpty);
    }),
  );
};

/**
 * The programs a script runs in the shell it is in, those of the scripts it nests included.
 */
const programsOf = (script: Script) => {
  return pipe(
    allPipelines(script),
    Array.flatMap(({ commands }) => {
      return Array.filter(commands, isSimpleCommand);
    }),
    Array.flatMap((command) => {
      return Option.toArray(currentShellProgram(command));
    }),
    HashSet.fromIterable,
  );
};

/**
 * The shells after a function definition, whose body is walked from them: the function's name among the movers of a
 * shell when a command anywhere in its body moves it (a `cd`, `pushd`, `popd`, a sourced script, a call of another
 * function that moves), so that a call of it loses the folder. For that the body is read once, not walked again: a move
 * it balances out still counts, and nested definitions cost no more than their size.
 */
export const afterDefinition = ({ body, name }: FunctionDefinition, shells: readonly Shell[], walk: Walk) => {
  walkApart(walk, [body], shells);

  if (!affordsDefinition(walk, shells)) {
    return shells;
  }

  const programs = programsOf(body);

  return Array.map(shells, (shell) => {
    const moves = Array.some([...MOVES, ...shell.movers], (program) => {
      return HashSet.has(programs, program);
    });

    return withFunction(shell, {
      moves,
      name,
    });
  });
};
