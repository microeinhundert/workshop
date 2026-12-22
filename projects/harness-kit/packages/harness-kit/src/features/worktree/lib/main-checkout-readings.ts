import { exceedsLimits, limitReached } from '@microeinhundert/harness-kit-shell-syntax';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Effect, Function, Option, Result, Schema } from 'effect';
import { CommandLine } from 'effect/process';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Judging, type Placed, placedCommands, reachingMainCheckout } from '#src/features/worktree/lib/main-checkout-reaching.ts';
import { mainCheckoutDecision, Unjudged, unjudgedDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { LineReadFailed } from '#src/features/worktree/model/main-checkout-failures.ts';
import { commandIn } from '#src/features/worktree/model/main-checkout-fix.ts';
import type { LineReading, ScreenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * A line a reading gives, with its judged commands placed.
 */
interface PlacedLine {
  readonly commands: readonly Placed[];
  readonly line: ScreenedLine;
}

/**
 * What the Policy cannot judge in a line, the first such thing: a line the parser reads only in part, a command whose
 * folder it cannot follow (with the same command in the worktree's root), or a line that leaves the shell in a folder
 * it cannot follow.
 */
const unjudgedOf = ({ commands, line }: PlacedLine, worktree: string): Option.Option<Unjudged> => {
  if (!line.complete) {
    return Option.some(
      Unjudged.Partial({
        worktree,
      }),
    );
  }

  const lost = Array.findFirst(commands, ({ folder }) => {
    return Option.isNone(folder);
  });

  if (Option.isSome(lost)) {
    return Option.some(
      Unjudged.Folder({
        command: CommandLine.display(lost.value.command.words),
        fix: commandIn(lost.value.command, worktree),
        worktree,
      }),
    );
  }

  return Option.liftPredicate(
    Unjudged.End({
      worktree,
    }),
    () => {
      return Array.some(line.ends, Option.isNone);
    },
  );
};

/**
 * Why a line is past a limit, for the debug log: the bound it reached, or the error the engine threw, and what was
 * being done then.
 */
interface LimitMet {
  readonly bound: string;
  readonly during: string;
}

/**
 * The refusal of a line past a limit, which the debug log explains.
 */
const limitRefusal = (reading: LineReading, { bound, during }: LimitMet, { checkouts, options }: Judging) => {
  const refusal = unjudgedDecision(
    options.decision,
    Unjudged.Limit({
      worktree: checkouts.worktree,
    }),
  );

  return Effect.logDebug('main_checkout_reading_limited').pipe(
    Effect.annotateLogs({
      bound,
      during,
      reading: reading.name,
    }),
    Effect.as(Option.some(refusal)),
  );
};

/**
 * Whether a defect is the reading of a line that stopped ({@link placedLine}).
 */
const isReadFailure = Schema.is(LineReadFailed);

/**
 * The line a reading gives, its commands placed: the words of a command nest the reading of its options as deeply as a
 * line nests its walk, so both may exceed what the call stack holds. An error a reading stops on is no failure a retry
 * of the call clears, so the Policy dies of it, and its fail mode answers and names it.
 */
const placedLine = (reading: LineReading, { meter }: Judging) => {
  return Effect.try({
    catch: (thrown) => {
      return LineReadFailed.make({
        cause: thrown,
        message: `The parser stopped on ${causeProblem(thrown)}`,
      });
    },
    try: (): PlacedLine => {
      const line = reading.read();

      return {
        commands: placedCommands(line, meter),
        line,
      };
    },
  }).pipe(Effect.orDie);
};

/**
 * The refusal of a line a reading read whole, if it gives one: of one that reaches the main checkout, or, with
 * `unknown: "refuse"`, of what the reading cannot judge.
 */
const judgedRefusal = Effect.fnUntraced(function* (placed: PlacedLine, judging: Judging) {
  const { checkouts, options } = judging;
  const reaching = yield* reachingMainCheckout(placed.line, placed.commands, judging);

  if (Option.isSome(reaching)) {
    return Option.some(
      mainCheckoutDecision(options.decision, {
        ...reaching.value,
        mainRoot: checkouts.mainRoot,
        worktree: checkouts.worktree,
      }),
    );
  }

  if (options.unknown !== 'refuse') {
    return Option.none();
  }

  return Option.map(unjudgedOf(placed, checkouts.worktree), (unjudged) => {
    return unjudgedDecision(options.decision, unjudged);
  });
});

/**
 * The refusal of a line one reading of it gives, if it does. What a reading found before it reached a bound of the
 * meter is not judged: it is a part of the line, in which nothing may show what the rest does. A judgement that finds
 * nothing and reached a bound did not look everywhere, so it refuses the line as well. So does a line that exceeds what
 * the call stack or a string holds (`exceedsLimits`), wherever it does: while it is read, or while the fix of a command
 * already found in the main checkout is written, which reads the command's words again. Any other defect stays one.
 */
const refusalOf = Effect.fnUntraced(
  function* (reading: LineReading, judging: Judging) {
    const placed = yield* placedLine(reading, judging);
    const whileRead = limitReached(judging.meter);

    if (Option.isSome(whileRead)) {
      return yield* limitRefusal(reading, whileRead.value, judging);
    }

    const refusal = yield* judgedRefusal(placed, judging);
    const whileJudged = limitReached(judging.meter);

    if (Option.isNone(refusal) && Option.isSome(whileJudged)) {
      return yield* limitRefusal(reading, whileJudged.value, judging);
    }

    return refusal;
  },
  (refusal, reading, judging) => {
    return Effect.catchDefect(refusal, (defect) => {
      if (!exceedsLimits(defect)) {
        return Effect.die(defect);
      }

      return limitRefusal(
        reading,
        {
          bound: causeProblem(defect),
          during: isReadFailure(defect) ? 'walking' : 'judging',
        },
        judging,
      );
    });
  },
);

/**
 * The Decision for a line: the refusal of the first of its readings that gives one, else an Allow. A reading is walked
 * only once those before it refuse nothing, so that a line the first of them refuses is answered by what it does and
 * not by what the others cost; and no reading goes past the meter, so that a line is always answered.
 */
export const lineDecision = Effect.fn('lineDecision')(function* (readings: readonly LineReading[], judging: Judging) {
  const refusal = yield* Effect.findFirstFilter(readings, (reading) => {
    return Effect.map(refusalOf(reading, judging), Result.fromOption(Function.constVoid));
  });

  return Option.getOrElse(refusal, () => {
    return DecisionSchema.cases.Allow.make({});
  });
});
