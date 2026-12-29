import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isFunctionLike, parentOfType } from '../../shared/lib/node-types.ts';
import { propertyValue } from '../../shared/lib/property-value.ts';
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
 * Whether a node names a reader of the time of day (`Clock.currentTimeMillis`,
 * `clock.currentTimeMillisUnsafe`, `DateTime.now`).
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
 * Whether an expression is a reading of the time of day: one yielded or called in place,
 * a date's milliseconds, and a `const` or a mapped function's parameter that holds one.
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
 * What an argument is written as: the value of the `const` it names, or the argument itself.
 */
const writtenArgument = (references: References, argument: ESTree.Node): ESTree.Node => {
  const written = unwrapSyntax(argument);

  return pipe(
    Option.liftPredicate(written, (node): node is ESTree.IdentifierReference => {
      return node.type === 'Identifier';
    }),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.flatMap(stableConstInitializer),
    Option.match({
      onNone: Function.constant(written),
      onSome: unwrapSyntax<ESTree.Node>,
    }),
  );
};

/**
 * Whether an argument of `Schedule.upTo` names a duration: an object
 * with the key `duration`, written in place or held by a `const`.
 */
const namesDuration = (references: References, argument: ESTree.Node): boolean => {
  const limits = writtenArgument(references, argument);

  return limits.type === 'ObjectExpression' && Option.isSome(propertyValue(limits, 'duration'));
};

/**
 * Whether a call makes a schedule that ends after a duration, which Effect measures by the time of day.
 */
const isTimedSchedule = (references: References, call: ESTree.CallExpression) => {
  if (isReferenceTo(references, call.callee, ['Schedule.during'])) {
    return true;
  }

  return (
    isReferenceTo(references, call.callee, ['Schedule.upTo']) &&
    Array.some(call.arguments, (argument) => {
      return namesDuration(references, argument);
    })
  );
};

/**
 * The message of a call that measures elapsed time by the time of day: a
 * schedule that ends after a duration, or the distance of two readings.
 */
const measuringCall = (references: References, call: ESTree.CallExpression): Option.Option<'elapsed' | 'schedule'> => {
  if (isTimedSchedule(references, call)) {
    return Option.some('schedule');
  }

  if (isReferenceTo(references, call.callee, ['DateTime.distance']) && areTwoReadings(references, call.arguments)) {
    return Option.some('elapsed');
  }

  return Option.none();
};

/**
 * Bans elapsed time measured by the time of day: as the difference of two readings of it (`Clock.currentTimeMillis`,
 * `DateTime.now`, `Date.now()`), written as a subtraction or as `DateTime.distance`, and by a schedule that ends after
 * a duration (`Schedule.upTo({ duration })`, `Schedule.during`), whose elapsed time Effect takes from the time of day.
 * The time of day is set forward and back while a program runs, by the network's time or by a person, and the
 * difference with it. The monotonic clock only goes forward. A reading set against a time from elsewhere (a file's
 * modification time, a header, a stored timestamp) is not reported, since only the time of day compares with one.
 */
export const noWallClockElapsed = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      BinaryExpression: (node) => {
        if (node.operator === '-' && areTwoReadings(references, [node.left, node.right])) {
          context.report({
            messageId: 'elapsed',
            node,
          });
        }
      },
      CallExpression: (node) => {
        Option.match(measuringCall(references, node), {
          onNone: Function.constVoid,
          onSome: (messageId) => {
            context.report({
              messageId,
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow measuring elapsed time by the time of day, as the difference of two readings or in a schedule that ends after a duration; read the monotonic clock.',
    },
    messages: {
      elapsed:
        'Measure elapsed time on the monotonic clock: `Effect.timed(effect)`, or `Duration.nanos(now - startedAt)` of two `Clock.monotonicTimeNanos` readings (`performance.now()` in a module that runs before Effect loads). The time of day is set forward and back while a program runs, and the difference of two readings of it with it.',
      schedule:
        'End the schedule on the monotonic clock: `schedule.pipe(forAtMost(limit))` of `@microeinhundert/effect-kit`. `Schedule.upTo({ duration })` and `Schedule.during` measure how long they ran by the time of day, so a clock that is set forward ends them early and one that is set back late. A count of tries stays `Schedule.upTo({ times })`.',
    },
    type: 'problem',
  },
});
