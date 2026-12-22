import { Array, Function, HashMap, HashSet, Match, MutableRef, Number, Option, pipe } from 'effect';

import type { Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, variableLookup } from '#src/features/invocation/model/shell-state.ts';
import type { VariableLookup } from '#src/features/invocation/model/word-value.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { AnyRedirection, Command, Pipeline } from '#src/features/syntax/model/syntax-tree.ts';
import { commandScripts } from '#src/features/syntax/model/traverse.ts';

/**
 * What a command costs a walk beside its text. The unit of the budget is about the time it takes to walk a character of
 * a command from one shell.
 */
const COMMAND_COST = 32;

/**
 * What parsing a character of a derived script costs, in the unit of the budget.
 */
const PARSED_COST = 4;

/**
 * What a derived script costs beside its text, in the unit of the budget: a parser and a walk of its own.
 */
const SCRIPT_COST = 256;

/**
 * Takes the given work from what the walk may still do, and tells whether it may go on.
 */
const spend = ({ budget }: Walk, work: number) => {
  return MutableRef.updateAndGet(budget, Number.subtract(work)) >= 0;
};

/**
 * Whether the walk stopped for want of work it may do, so that it read the line only in part.
 */
export const isSpent = ({ budget }: Walk) => {
  return MutableRef.get(budget) < 0;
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
 * What walking a command from one shell costs beside the commands it nests, which cost their own: its text, or, for a
 * compound command, its redirections and each script it may run.
 */
const commandCost = (command: Command): number => {
  return Match.value(command).pipe(
    Match.tag('FunctionDefinition', ({ span }) => {
      return COMMAND_COST + lengthOf(span);
    }),
    Match.tag('SimpleCommand', ({ redirections, span }) => {
      return COMMAND_COST + lengthOf(span) + redirectionsLength(redirections);
    }),
    Match.tag('ArithmeticCommand', 'ArithmeticFor', 'Case', 'For', 'Group', 'If', 'Loop', 'Subshell', (compound) => {
      return COMMAND_COST * (1 + commandScripts(compound).length) + redirectionsLength(compound.redirections);
    }),
    Match.exhaustive,
  );
};

/**
 * How much a shell holds, which telling it from another shell, or changing it, reads: its variables, functions and
 * folders.
 */
const heldBy = ({ cwd, locked, movers, stack, variables }: Shell) => {
  const folder = Option.getOrElse(cwd, Function.constant(''));

  return Number.sumAll([HashMap.size(variables), HashSet.size(locked), movers.length, stack.length, folder.length]);
};

/**
 * What the given shells hold together.
 */
const heldByAll = (shells: readonly Shell[]) => {
  return Number.sumAll(Array.map(shells, heldBy));
};

/**
 * Whether the walk may tell the given shells apart, each of which costs what it holds.
 */
export const affordsShells = (walk: Walk, shells: readonly Shell[]) => {
  return spend(walk, shells.length + heldByAll(shells));
};

/**
 * Whether the walk may walk a pipeline from the given shells: each costs the pipeline's commands and what it holds.
 */
export const affordsPipeline = (walk: Walk, { commands }: Pipeline, shells: readonly Shell[]) => {
  return spend(walk, shells.length * Number.sumAll(Array.map(commands, commandCost)) + commands.length * heldByAll(shells));
};

/**
 * Whether the walk may parse the text of a derived script and walk it.
 */
export const affordsText = (walk: Walk, text: string) => {
  return spend(walk, SCRIPT_COST + text.length * PARSED_COST);
};

/**
 * The value of a variable where the walk stands, as `variableLookup` gives it, at the cost of its length: a value past
 * what the walk may still read is unknown, so that no text doubles (`A=$A$A`) past the budget.
 */
export const walkLookup = (walk: Walk, shell: Shell): VariableLookup => {
  const lookup = variableLookup(shell, walk.location);

  return (name) => {
    return Option.filter(lookup(name), (value) => {
      return spend(walk, value.length);
    });
  };
};
