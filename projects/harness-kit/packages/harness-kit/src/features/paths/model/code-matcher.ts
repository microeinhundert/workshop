import { Array, Effect, Option, pipe, String } from 'effect';

import { startAutomatonScan } from '#src/features/paths/model/code-automaton.ts';
import type { Program } from '#src/features/paths/model/code-program.ts';
import type { CodeScan, Span } from '#src/features/paths/model/code-scan.ts';

/**
 * Whether the code holds every text of the program as written, in order, each after the one before it: code that lacks
 * one cannot be matched, whatever its wildcards stand for.
 */
const holdsLiterals = (program: Program, code: string) => {
  return Option.isSome(
    Array.reduce(program.literals, Option.some(0), (from, literal) => {
      return Option.flatMap(from, (start) => {
        return pipe(
          code,
          String.slice(start),
          String.indexOf(literal),
          Option.map((at) => {
            return start + at + literal.length;
          }),
        );
      });
    }),
  );
};

/**
 * Reads the code a step at a time, giving the other fibers of the runtime, and the timers a Policy's timeout is, their
 * turn between steps: a long code is read in as many turns as it has steps, and a fiber that times out stops at the
 * next one.
 */
const scanned = (scan: CodeScan): Effect.Effect<Option.Option<Span>> => {
  return Effect.suspend(() => {
    const { done, found } = scan.step();

    if (done) {
      return Effect.succeed(found);
    }

    return Effect.flatMap(Effect.yieldNow, () => {
      return scanned(scan);
    });
  });
};

/**
 * The span of the first text of the code that the program matches, the one that starts first, found in a time
 * proportional to the length of the code and the size of the pattern; none when the code holds none. The code is read
 * in steps with the other fibers given their turn between them (`scanned`), so that a timeout interrupts the reading of
 * a long code.
 */
export const findMatch = (program: Program, code: string): Effect.Effect<Option.Option<Span>> => {
  if (program.accepts) {
    return Effect.succeedSome<Span>({
      end: 0,
      start: 0,
    });
  }

  if (!holdsLiterals(program, code)) {
    return Effect.succeedNone;
  }

  return pipe(startAutomatonScan(program, code), scanned);
};
