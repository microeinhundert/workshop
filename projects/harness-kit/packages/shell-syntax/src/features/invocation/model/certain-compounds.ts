import { Array, Equal, Function, Match, Option } from 'effect';

import { afterArithmetic, unknownShell } from '#src/features/invocation/model/certain-shells.ts';
import { afterPossibleCompound } from '#src/features/invocation/model/possible-compounds.ts';
import { anyOf, forgetful, joinedOf } from '#src/features/invocation/model/possible-shells.ts';
import { type CurrentShellCompound, type Outcome, settled, type Walk } from '#src/features/invocation/model/reading.ts';
import { type Shell, withVariable } from '#src/features/invocation/model/shell-state.ts';
import type { ArithmeticCommand, ArithmeticFor, For, Loop } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * One run of a loop from the given shells: every shell it is in at its end, or leaves the loop in.
 */
type LoopRun = (shells: readonly Shell[]) => readonly Shell[];

/**
 * Whether what a run from a known folder shows holds from a reached one too: it is the same, or the run knew none.
 */
const standsForFolder = (known: Option.Option<string>, reached: Option.Option<string>) => {
  return Option.isNone(known) || Equal.equals(known, reached);
};

/**
 * Whether a run started in one shell shows what a run started in the other does. No variable tells them apart, since
 * the first knows none the line set.
 */
const standsFor = (start: Shell, reached: Shell) => {
  return standsForFolder(start.cwd, reached.cwd) && standsForFolder(start.previous, reached.previous);
};

/**
 * The shells after the further runs of a loop, from the one shell that stands for all it was in, every variable
 * forgotten; where they move that shell, once more from one that knows nothing, which holds for every run.
 */
const afterFurtherRuns = (run: LoopRun, start: Shell) => {
  const further = run([start]);

  const covers = Array.every(further, (reached) => {
    return standsFor(start, reached);
  });

  if (covers) {
    return further;
  }

  return [...further, ...run([unknownShell(start)])];
};

/**
 * The shells a loop may be in or leave, walked as often as it takes to know what every further run does: once where a
 * run changes nothing, else twice or three times.
 */
const afterRuns = (run: LoopRun, shells: readonly Shell[], walk: Walk) => {
  const reached = anyOf(walk, shells, run(shells));

  const changes = Array.some(reached, (shell) => {
    return !Array.contains(shells, shell);
  });

  if (!changes) {
    return reached;
  }

  return Option.match(joinedOf(walk, reached), {
    onNone: Function.constant(reached),
    onSome: (joined) => {
      return anyOf(walk, reached, afterFurtherRuns(run, forgetful(joined)));
    },
  });
};

/**
 * The shells a loop goes on from and those it ends in, by its condition's outcome.
 */
const branches = (keyword: Loop['keyword'], { failed, succeeded }: Outcome) => {
  return Match.value(keyword).pipe(
    Match.when('until', () => {
      return {
        leaving: succeeded,
        repeating: failed,
      };
    }),
    Match.when('while', () => {
      return {
        leaving: failed,
        repeating: succeeded,
      };
    }),
    Match.exhaustive,
  );
};

/**
 * The shells after a `while` or `until` loop.
 */
const afterLoop = ({ body, condition, keyword }: Loop, shells: readonly Shell[], walk: Walk) => {
  return afterRuns(
    (entering) => {
      const { leaving, repeating } = branches(keyword, walk.walkScript(condition, entering, walk));

      return anyOf(walk, leaving, walk.walkScript(body, repeating, walk).after);
    },
    shells,
    walk,
  );
};

/**
 * The shells after a `for` or `select` loop, in whose body the walk does not know the loop's variable, or those before
 * it where it has nothing to loop over.
 */
const afterFor = ({ body, variable }: For, shells: readonly Shell[], walk: Walk) => {
  return afterRuns(
    (entering) => {
      const started = Array.map(entering, (shell) => {
        return withVariable(shell, variable, Option.none());
      });

      return walk.walkScript(body, started, walk).after;
    },
    shells,
    walk,
  );
};

/**
 * The shells after a command's arithmetic.
 */
const afterEachArithmetic = (command: ArithmeticCommand | ArithmeticFor, shells: readonly Shell[]) => {
  return Array.map(shells, (shell) => {
    return afterArithmetic(shell, command);
  });
};

/**
 * The shells after a C-style `for` loop, whose header sets variables as other arithmetic does (`afterArithmetic`).
 */
const afterArithmeticFor = (loop: ArithmeticFor, shells: readonly Shell[], walk: Walk) => {
  return afterRuns(
    (entering) => {
      return walk.walkScript(loop.body, entering, walk).after;
    },
    afterEachArithmetic(loop, shells),
    walk,
  );
};

/**
 * The outcome of a compound command that runs in the current shell, of which only what is certain is known: a loop is
 * walked until no further run can tell more, and arithmetic that assigns may have set any variable of the line.
 */
export const afterCertainCompound = (command: CurrentShellCompound, shells: readonly Shell[], walk: Walk): Outcome => {
  return Match.value(command).pipe(
    Match.tag('Loop', (loop) => {
      return settled(afterLoop(loop, shells, walk));
    }),
    Match.tag('For', (loop) => {
      return settled(afterFor(loop, shells, walk));
    }),
    Match.tag('ArithmeticFor', (loop) => {
      return settled(afterArithmeticFor(loop, shells, walk));
    }),
    Match.tag('ArithmeticCommand', (arithmetic) => {
      return settled(afterEachArithmetic(arithmetic, shells));
    }),
    Match.orElse((compound) => {
      return afterPossibleCompound(compound, shells, walk);
    }),
  );
};
