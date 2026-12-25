import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { isFunctionLike, stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { parentOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The members of the clock service that read the time of day: its effects and its unsafe calls.
 */
const WALL_CLOCK_MEMBERS = ['currentTimeMillis', 'currentTimeMillisUnsafe', 'currentTimeNanos', 'currentTimeNanosUnsafe'];

/**
 * The other references that read the time of day: Effect's dates and the language's clock.
 */
const DATE_READERS = ['Date.now', 'DateTime.now', 'DateTime.nowInCurrentZone', 'DateTime.nowUnsafe'];

/**
 * The functions that turn a date into a number: what they return is as much a reading as the date.
 */
const DATE_CONVERSIONS = ['DateTime.toEpochMillis', 'DateTime.toEpochSeconds'];

/**
 * The functions that hand what their first argument, an effect, yields to a function, their second.
 */
const MAPPERS = ['Effect.andThen', 'Effect.flatMap', 'Effect.map', 'Effect.tap'];

/**
 * Whether a node names a reader of the time of day (`Clock.currentTimeMillis`, `clock.currentTimeMillisUnsafe`,
 * `DateTime.now`).
 */
const isWallClockReader = (references: References, node: ESTree.Node) => {
  const reader = unwrapSyntax(node);

  if (reader.type !== 'MemberExpression') {
    return false;
  }

  const readsClock = Option.exists(memberName(reader), (name) => {
    return Array.contains(WALL_CLOCK_MEMBERS, name);
  });

  return readsClock || isReferenceTo(references, reader, DATE_READERS);
};

/**
 * Whether a binding is the parameter of a function that a call maps over a reader of the time of day:
 * `Effect.map(Clock.currentTimeMillis, (now) => …)`.
 */
const isMappedReading = (references: References, variable: Variable) => {
  return pipe(
    Array.head(variable.defs),
    Option.filter(({ type }) => {
      return type === 'Parameter';
    }),
    Option.map(({ node }) => {
      return node;
    }),
    Option.filter(isFunctionLike),
    Option.flatMap((mapped) => {
      return parentOfType(mapped, 'CallExpression');
    }),
    Option.filter((call) => {
      return isReferenceTo(references, call.callee, MAPPERS);
    }),
    Option.flatMap((call) => {
      return Array.head(call.arguments);
    }),
    Option.exists((mappedOver) => {
      return isWallClockReader(references, mappedOver);
    }),
  );
};

/**
 * Whether an expression is a reading of the time of day: one yielded or called in place, a date's milliseconds, and a
 * `const` or a mapped function's parameter that holds one.
 */
const isWallClockReading = (references: References, node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      if (isReferenceTo(references, call.callee, DATE_CONVERSIONS)) {
        return Option.exists(Array.head(call.arguments), (date) => {
          return isWallClockReading(references, date);
        });
      }

      return isWallClockReader(references, call.callee);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(references.sourceCode, identifier), (variable) => {
        return Option.match(stableConstInitializer(variable), {
          onNone: () => {
            return isMappedReading(references, variable);
          },
          onSome: (initializer) => {
            return isWallClockReading(references, initializer);
          },
        });
      });
    }),
    Match.discriminator('type')('YieldExpression', ({ argument }) => {
      return Predicate.isNotNull(argument) && isWallClockReader(references, argument);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the operands of a difference are two, both readings of the time of day.
 */
const areTwoReadings = (references: References, operands: readonly ESTree.Node[]) => {
  return (
    Predicate.isTupleOf(operands, 2) &&
    Array.every(operands, (operand) => {
      return isWallClockReading(references, operand);
    })
  );
};

/**
 * Bans elapsed time measured as the difference of two readings of the time of day (`Clock.currentTimeMillis`,
 * `DateTime.now`, `Date.now()`), written as a subtraction or as `DateTime.distance`: the time of day is set forward and
 * back while a program runs, by the network's time or by a person, and the difference with it. The monotonic clock only
 * goes forward. A reading set against a time from elsewhere (a file's modification time, a header, a stored timestamp)
 * is not reported, since only the time of day compares with one.
 */
export const noWallClockElapsed = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a node that takes the difference of the given expressions, where both are readings of the time of day.
     */
    const reportDifference = (node: ESTree.Node, operands: readonly ESTree.Node[]) => {
      if (!areTwoReadings(references, operands)) {
        return;
      }

      context.report({
        messageId: 'elapsed',
        node,
      });
    };

    return {
      BinaryExpression: (node) => {
        if (node.operator !== '-') {
          return;
        }

        reportDifference(node, [node.left, node.right]);
      },
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['DateTime.distance'])) {
          return;
        }

        reportDifference(node, node.arguments);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow measuring elapsed time as the difference of two readings of the time of day; read the monotonic clock.',
    },
    messages: {
      elapsed:
        'Measure elapsed time on the monotonic clock: `Effect.timed(effect)`, or `Duration.nanos(now - startedAt)` of two `Clock.monotonicTimeNanos` readings (`performance.now()` in a module that runs before Effect loads). The time of day is set forward and back while a program runs, and the difference of two readings of it with it.',
    },
    type: 'problem',
  },
});
