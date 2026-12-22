import { engineLimit, type ParseStop } from '@microeinhundert/harness-kit-shell-syntax';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Effect, Function, Option, pipe, type PlatformError, Ref, Result } from 'effect';
import { CommandLine } from 'effect/process';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { engineLimitMet, limitRefusal, meterLimit, parseLimit } from '#src/features/worktree/lib/main-checkout-limits.ts';
import { type Judging, type LineScope, type Placed, placedCommands, reachingMainCheckout } from '#src/features/worktree/lib/main-checkout-reaching.ts';
import { mainCheckoutDecision } from '#src/features/worktree/model/main-checkout-commands.ts';
import { LineReadFailed, LineTooDeep } from '#src/features/worktree/model/main-checkout-failures.ts';
import { commandIn } from '#src/features/worktree/model/main-checkout-fix.ts';
import { Unjudged, unjudgedDecision } from '#src/features/worktree/model/main-checkout-unjudged.ts';
import type { LineReading, ScreenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * A line, the reading that gives it, and its judged commands placed.
 */
interface PlacedLine {
  readonly commands: readonly Placed[];
  readonly line: ScreenedLine;
  readonly reading: LineReading;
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
 * Why a reading stopped, from what was thrown: a limit of the engine the line exceeds, or a defect of the parser.
 */
const readingStopped = (cause: unknown) => {
  return Option.match(engineLimit(cause), {
    onNone: () => {
      return LineReadFailed.make({
        cause,
        message: `The parser stopped on ${causeProblem(cause)}`,
      });
    },
    onSome: (problem) => {
      return LineTooDeep.make({
        message: `The line exceeds what the engine holds: ${problem}`,
        problem,
      });
    },
  });
};

/**
 * The line a reading gives, its commands placed: both may exceed what the call stack holds, which fails with
 * `LineTooDeep`. Any other error a reading stops on is no failure a retry of the call clears, so the Policy dies of it,
 * and its fail mode answers and names it.
 */
const placedLine = (reading: LineReading, { meter }: Judging) => {
  return Effect.try({
    catch: readingStopped,
    try: (): PlacedLine => {
      const line = reading.read();

      return {
        commands: placedCommands(line, meter),
        line,
        reading,
      };
    },
  }).pipe(Effect.catchTag('LineReadFailed', Effect.die));
};

/**
 * The refusal of a line that reaches the main checkout, if it does by what a reading of it shows.
 */
const reachingRefusal = Effect.fnUntraced(function* ({ commands, line }: PlacedLine, judging: Judging) {
  const { checkouts, options } = judging;
  const reaching = yield* reachingMainCheckout(line, commands, judging);

  return Option.map(reaching, (found) => {
    return mainCheckoutDecision(options.decision, {
      ...found,
      mainRoot: checkouts.mainRoot,
      worktree: checkouts.worktree,
    });
  });
});

/**
 * Notes a defect the parser stopped on in the debug log, and gives the failure the Policy dies of where nothing else
 * answers for the line.
 */
const parseFailed = ({ problem }: ParseStop, reading: LineReading) => {
  return Effect.logDebug('main_checkout_parse_stopped').pipe(
    Effect.annotateLogs({
      problem,
      reading: reading.name,
    }),
    Effect.as(
      LineReadFailed.make({
        cause: problem,
        message: `The parser stopped on ${problem}`,
      }),
    ),
  );
};

/**
 * The refusal of a line that is not known to reach the main checkout, with `unknown: "refuse"`, for what the reading
 * cannot judge in it. A line the parser stopped on by a defect of its own is one it reads in part, which this refuses;
 * where `unknown` lets that through the Policy dies of the defect, so that its fail mode answers and names it.
 */
const unjudgedRefusal = Effect.fnUntraced(function* (placed: PlacedLine, { checkouts, options }: Judging) {
  const failure = yield* pipe(
    Array.head(placed.line.stops),
    Option.map((stop) => {
      return parseFailed(stop, placed.reading);
    }),
    Effect.transposeOption,
  );

  const refusal = pipe(
    Option.liftPredicate(placed, () => {
      return options.unknown === 'refuse';
    }),
    Option.flatMap((unknown) => {
      return unjudgedOf(unknown, checkouts.worktree);
    }),
    Option.map((unjudged) => {
      return unjudgedDecision(options.decision, unjudged);
    }),
  );

  if (Option.isNone(refusal) && Option.isSome(failure)) {
    return yield* Effect.die(failure.value);
  }

  return refusal;
});

/**
 * The refusal of a line whose reading shows nothing in the main checkout, if there is one: a judgement that finds
 * nothing and reached a bound did not look everywhere, and what the text of a script does that the parser could not
 * hold (`stops`) was not seen at all; else for what the Policy cannot judge in it.
 */
const unreachedRefusal = Effect.fnUntraced(function* (placed: PlacedLine, judging: Judging) {
  const limit = Option.orElse(meterLimit(judging.meter), () => {
    return parseLimit(placed.line.stops);
  });

  if (Option.isSome(limit)) {
    return yield* limitRefusal(placed.reading, limit.value, judging);
  }

  return yield* unjudgedRefusal(placed, judging);
});

/**
 * The refusal of a line the judgement of one reading of it gives, if it does. A line that exceeds what the engine holds
 * meanwhile, the fix of a command already found in the main checkout included, which reads the command's words again,
 * is refused as one past a bound. The engine throws that from no place of its own, so it is told from the defect it
 * comes as; any other defect stays one.
 */
const judgedRefusal = Effect.fnUntraced(
  function* (placed: PlacedLine, judging: Judging) {
    const refusal = yield* reachingRefusal(placed, judging);

    if (Option.isSome(refusal)) {
      return refusal;
    }

    return yield* unreachedRefusal(placed, judging);
  },
  (refusal, { reading }, judging) => {
    return Effect.catchDefect(refusal, (defect) => {
      return Option.match(engineLimit(defect), {
        onNone: () => {
          return Effect.die(defect);
        },
        onSome: (problem) => {
          return limitRefusal(reading, engineLimitMet(problem, 'judging'), judging);
        },
      });
    });
  },
);

/**
 * The refusal of a line one reading of it gives, if it does. What a reading found before it reached a bound of the
 * meter shows nothing, since placing it takes from the same meter, which gives no more: such a line is refused as one
 * past the bound ({@link unreachedRefusal}). So is a line that exceeds what the engine holds while it is walked; one
 * that did so while it was parsed is judged by what the parser read of it first.
 */
const refusalOf = Effect.fnUntraced(
  function* (reading: LineReading, judging: Judging) {
    const placed = yield* placedLine(reading, judging);

    return yield* judgedRefusal(placed, judging);
  },
  (refusal, reading, judging) => {
    return Effect.catchTag(refusal, 'LineTooDeep', ({ problem }) => {
      return limitRefusal(reading, engineLimitMet(problem, 'walking'), judging);
    });
  },
);

/**
 * The Decision for a line: the refusal of the first of its readings that gives one, else an Allow. A reading is walked
 * only once those before it refuse nothing, so that a line the first of them refuses is answered by what it does and
 * not by what the others cost; and no reading goes past the meter, so that a line is always answered. A line nothing
 * refuses fails where a folder or path of it could not be resolved, so that the fail mode answers for it.
 */
export const lineDecision = Effect.fn('lineDecision')(function* (readings: readonly LineReading[], scope: LineScope) {
  const judging: Judging = {
    ...scope,
    unresolved: yield* Ref.make(Option.none<PlatformError.PlatformError>()),
  };

  const refusal = yield* Effect.findFirstFilter(readings, (reading) => {
    return Effect.map(refusalOf(reading, judging), Result.fromOption(Function.constVoid));
  });

  if (Option.isSome(refusal)) {
    return refusal.value;
  }

  const unresolved = yield* Ref.get(judging.unresolved);

  if (Option.isSome(unresolved)) {
    return yield* unresolved.value;
  }

  return DecisionSchema.cases.Allow.make({});
});
