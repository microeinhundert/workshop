import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, Order, pipe, Predicate, Record, Result } from 'effect';

/**
 * A decision record's path, any folder's `docs/adr/` followed by the record's four-digit number and its title: the
 * number is the first group.
 */
const DECISION_PATH = /(?:^|\/)docs\/adr\/(\d{4})-[^/]+\.md$/u;

/**
 * How to settle a number two decisions take.
 */
const FIX = 'Give the newer decision the next number after the highest in any docs/adr/ folder (its file name, its title and every citation of it), since one sequence numbers the decisions of the whole repository.';

/**
 * A decision record's path with its number, a failure for any other path.
 */
const requireNumberedDecision = (path: string) => {
  const number = DECISION_PATH.exec(path)?.[1];

  if (Predicate.isUndefined(number)) {
    return Result.failVoid;
  }

  return Result.succeed({
    number,
    path,
  });
};

/**
 * The paths of the decision records among the files, by their number, in the order of the numbers.
 */
const decisionsByNumber = (files: readonly TextFile[]) => {
  return pipe(
    files,
    Array.filterMap(({ path }) => {
      return requireNumberedDecision(path);
    }),
    Array.groupBy(({ number }) => {
      return number;
    }),
    Record.toEntries,
    Array.sortWith(([number]) => {
      return number;
    }, Order.String),
  );
};

/**
 * Builds the `adr-numbers` Check: every number of a decision record is taken once across every `docs/adr/` folder of
 * the repository, the root's and each project's, since one sequence numbers them all and a decision is cited by its
 * number. Two sessions that each take the next free number in their own checkout clash only once both merge; the
 * Check reports a number taken twice, once, with every record that takes it.
 */
export const ADR_NUMBERS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          Array.filterMap(decisionsByNumber(context.files), ([number, decisions]) => {
            if (!Predicate.isTupleOfAtLeast(decisions, 2)) {
              return Result.failVoid;
            }

            const paths = pipe(
              decisions,
              Array.map(({ path }) => {
                return path;
              }),
              Array.sort(Order.String),
            );

            return Result.succeed({
              fix: FIX,
              message: `ADR ${number} is the number of ${paths.length} decisions: ${Array.join(paths, ', ')}.`,
              subject: `ADR ${number}`,
            });
          }),
        );
      },
    };
  },
  name: 'adr-numbers',
  options: NoOptionsSchema,
});
