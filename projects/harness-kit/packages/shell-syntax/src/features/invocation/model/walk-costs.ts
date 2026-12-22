import { Array, Function, HashMap, HashSet, Match, Number, Option, pipe, String } from 'effect';

import type { Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, variableLookup } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { AnyRedirection, Command, Pipeline } from '#src/features/syntax/model/syntax-tree.ts';
import { commandScripts, commandWords } from '#src/features/syntax/model/traverse.ts';
import { spend } from '#src/features/syntax/model/work-meter.ts';

/**
 * What walking a command from one shell costs beside its text, in the units of the walk's meter.
 */
const COMMAND_COST = 300;

/**
 * What a word, an assignment or a redirection of a command costs beside its characters: read as a text and as a value,
 * taken apart and kept.
 */
const WORD_COST = 100;

/**
 * What a character of a command costs, which each shell reads again: its words are made, joined and tested.
 */
const TEXT_COST = 3;

/**
 * What a character of a function's body costs its definition, which looks through every command of the body, those of
 * the definitions it nests included, for one that moves the shell.
 */
const DEFINED_COST = 12;

/**
 * What a derived script costs beside its text: a parser and a walk of its own.
 */
const SCRIPT_COST = 1000;

/**
 * What telling two shells apart costs for each thing they hold beside its characters, hashed and compared.
 */
const HELD_COST = 25;

/**
 * Whether the walk may go on after the given work; every charge of a walk is made here, before the work is done.
 */
const affords = ({ meter }: Walk, work: number) => {
  return spend(meter, work, 'walking');
};

/**
 * The number of characters a span holds.
 */
const lengthOf = ({ end, start }: Span) => {
  return end - start;
};

/**
 * The spans a redirection stands in: its own, and that of the body of a heredoc.
 */
const redirectionSpans = (redirection: AnyRedirection): readonly Span[] => {
  return Match.valueTags(redirection, {
    Heredoc: ({ bodySpan, span }) => {
      return [span, ...Option.toArray(bodySpan)];
    },
    HereString: ({ span }) => {
      return [span];
    },
    Redirection: ({ span }) => {
      return [span];
    },
  });
};

/**
 * The number of characters the redirections of a command hold.
 */
const redirectionsLength = (redirections: readonly AnyRedirection[]) => {
  return pipe(redirections, Array.flatMap(redirectionSpans), Array.map(lengthOf), Number.sumAll);
};

/**
 * The number of characters the words a compound command holds itself have: the items of a `for`, the patterns of a
 * `case`.
 */
const wordsLength = (command: Command) => {
  return pipe(
    commandWords(command),
    Array.map(({ span }) => {
      return lengthOf(span);
    }),
    Number.sumAll,
  );
};

/**
 * What walking a command from one shell costs beside the commands it nests, which cost their own: its text, or, for a
 * compound command, its own words, its redirections and each script it may run.
 */
const commandCost = (command: Command): number => {
  return Match.value(command).pipe(
    Match.tag('FunctionDefinition', ({ span }) => {
      return COMMAND_COST + DEFINED_COST * lengthOf(span);
    }),
    Match.tag('SimpleCommand', ({ assignments, redirections, span, words }) => {
      const parts = assignments.length + redirections.length + words.length;

      return COMMAND_COST + WORD_COST * parts + TEXT_COST * (lengthOf(span) + redirectionsLength(redirections));
    }),
    Match.tag('ArithmeticCommand', 'ArithmeticFor', 'Case', 'For', 'Group', 'If', 'Loop', 'Subshell', (compound) => {
      return COMMAND_COST * (1 + commandScripts(compound).length) + TEXT_COST * (wordsLength(compound) + redirectionsLength(compound.redirections));
    }),
    Match.exhaustive,
  );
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
 * Whether the walk may walk a pipeline from the given shells: each reads the text of the pipeline's commands, and each
 * command what the shell holds and the wrappers it stands behind.
 */
export const affordsPipeline = (walk: Walk, { commands }: Pipeline, shells: readonly Shell[]) => {
  const text = Number.sumAll(Array.map(commands, commandCost)) + commands.length * walk.wrappers.length;
  const held = Number.sumAll(Array.map(shells, readByCommand));

  return affords(walk, shells.length * text + commands.length * held);
};

/**
 * Whether the walk may note a function among those that move the given shells, or read which of them its body calls.
 */
export const affordsDefinition = (walk: Walk, shells: readonly Shell[]) => {
  return affords(walk, Number.sumAll(Array.map(shells, moversCost)));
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
      return affords(walk, HELD_COST + TEXT_COST * value.length);
    });
  };
};
