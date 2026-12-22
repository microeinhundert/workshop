import { Array, Function, HashMap, HashSet, Number, Option, String } from 'effect';

import { compoundCost, redirectionsCost, simpleCommandCost } from '#src/features/invocation/model/command-costs.ts';
import type { Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, variableLookup } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { AnyRedirection, Command, SimpleCommand } from '#src/features/syntax/model/syntax-tree.ts';
import { spend } from '#src/features/syntax/model/work-meter.ts';

/**
 * What a derived script costs beside its text: a parser and a walk of its own.
 */
const SCRIPT_COST = 1000;

/**
 * What a character of a variable's value costs a word that reads it.
 */
const VALUE_COST = 3;

/**
 * What telling two shells apart costs for each thing they hold beside its characters, hashed and compared.
 */
const HELD_COST = 25;

/**
 * Whether the walk may go on after the given work; every charge of a walk is made here, before the work is done. A
 * charge is also where the time is looked at, so what each shell reads is charged shell by shell, never for all at
 * once.
 */
const affords = ({ meter }: Walk, work: number) => {
  return spend(meter, work, 'walking');
};

/**
 * The number of characters of a text that may be unknown.
 */
const knownLength = (text: Option.Option<string>) => {
  return Option.match(text, {
    onNone: Function.constant(0),
    onSome: String.length,
  });
};

/**
 * What the names of the functions that move a shell cost to look through.
 */
const moversCost = ({ movers }: Shell) => {
  return HELD_COST * movers.length + Number.sumAll(Array.map(movers, String.length));
};

/**
 * How many characters of a folder a unit copies or tests at once: whole, by the engine, not one by one.
 */
const COPIED_AT_ONCE = 8;

/**
 * What a shell holds that every command may read: its folders, and the names of the functions that move it, which a
 * program is only looked up among.
 */
const readByCommand = ({ cwd, movers, previous, stack }: Shell) => {
  return (knownLength(cwd) + knownLength(previous)) / COPIED_AT_ONCE + stack.length + movers.length;
};

/**
 * Everything a shell holds, which telling it from another shell hashes: the characters of its folders, of the names and
 * values of its variables and of the names it knows, and what each costs beside them.
 */
const heldBy = (shell: Shell) => {
  const variables = HashMap.reduce(shell.variables, 0, (sum, value, name) => {
    return sum + HELD_COST + name.length + knownLength(value);
  });

  const locked = HashSet.reduce(shell.locked, 0, (sum, name) => {
    return sum + HELD_COST + name.length;
  });

  const stack = Number.sumAll(
    Array.map(shell.stack, (folder) => {
      return HELD_COST + knownLength(folder);
    }),
  );

  return HELD_COST + knownLength(shell.cwd) + knownLength(shell.previous) + moversCost(shell) + variables + locked + stack;
};

/**
 * What the given shells hold together.
 */
const heldByAll = (shells: readonly Shell[]) => {
  return Number.sumAll(Array.map(shells, heldBy));
};

/**
 * Whether the walk may tell the given shells apart. The first time it meets a shell it hashes all the shell holds; the
 * hash stays with the shell (`Hash`), so that every later time costs no more than looking at it.
 */
export const affordsTelling = (walk: Walk, shells: readonly Shell[]) => {
  const fresh = Array.filter(shells, (shell) => {
    return !walk.told.has(shell);
  });

  Array.forEach(fresh, (shell) => {
    walk.told.add(shell);
  });

  return affords(walk, HELD_COST * shells.length + heldByAll(fresh));
};

/**
 * Whether the walk may join the given shells into one, which reads all that each of them holds.
 */
export const affordsJoining = (walk: Walk, shells: readonly Shell[]) => {
  return affords(walk, heldByAll(shells));
};

/**
 * What a simple command costs each shell it is walked from: the function takes one shell after another, and tells
 * whether the walk may go on with it. A shell reads all of the command's text, and the command what the shell holds and
 * the wrappers it stands behind.
 */
export const affordingShell = (walk: Walk, command: SimpleCommand) => {
  const cost = simpleCommandCost(command) + walk.wrappers.length;

  return (shell: Shell) => {
    return affords(walk, cost + readByCommand(shell));
  };
};

/**
 * Whether the walk may walk a compound command, beside the commands it nests and what each shell reads of it, which
 * cost their own.
 */
export const affordsCompound = (walk: Walk, command: Exclude<Command, SimpleCommand>) => {
  return affords(walk, compoundCost(command) + walk.wrappers.length);
};

/**
 * Whether the walk may note a function among those that move the given shells, or read which of them its body calls.
 */
export const affordsDefinition = (walk: Walk, shells: readonly Shell[]) => {
  return affords(walk, Number.sumAll(Array.map(shells, moversCost)));
};

/**
 * Whether a shell may read the redirections of a compound command.
 */
export const affordsRedirections = (walk: Walk, redirections: readonly AnyRedirection[]) => {
  return affords(walk, redirectionsCost(redirections));
};

/**
 * Whether the walk may read a command once more in a shell, for the text it writes to the shell it is piped into.
 */
export const affordsFeeding = (walk: Walk, command: SimpleCommand) => {
  return affords(walk, simpleCommandCost(command));
};

/**
 * Whether the walk may resolve the given number of paths from a shell's folder, each of which reads all of it.
 */
export const affordsPaths = (walk: Walk, { cwd }: Shell, paths: number) => {
  return affords(walk, paths * knownLength(cwd));
};

/**
 * Whether the walk may read a derived script, whose text its parse takes from the meter itself.
 */
export const affordsScript = (walk: Walk) => {
  return affords(walk, SCRIPT_COST);
};

/**
 * The value of a variable where the walk stands, as `variableLookup` gives it, at the cost of its length: a value past
 * what the walk may still read is unknown, so that no text doubles (`A=$A$A`) past the walk's bound.
 */
export const walkLookup = (walk: Walk, shell: Shell): VariableLookup => {
  const lookup = variableLookup(shell, walk.location);

  return (name) => {
    return Option.filter(lookup(name), (value) => {
      return affords(walk, HELD_COST + VALUE_COST * value.length);
    });
  };
};
