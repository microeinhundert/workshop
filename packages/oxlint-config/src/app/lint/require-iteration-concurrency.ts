import { Array, Data, Function, HashMap, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Fix, type Fixer } from 'vite-plus/lint/plugins';

import { namedDefinition } from '../../shared/lib/called-definition.ts';
import { mayHoldOption } from '../../shared/lib/child-process-options.ts';
import { isEffectful, isSurelyEffect } from '../../shared/lib/effect-values.ts';
import { ARRAY_BY_LOCAL_EVIDENCE, isKnownArray } from '../../shared/lib/known-array.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { pipeCall, previousStep } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that also filters with a plain predicate, which runs no effect and takes no options.
 */
const FILTER = 'Effect.filter';

/**
 * The function that runs one effect a number of times, the effect first in its data-first form.
 */
const REPLICATION = 'Effect.replicateEffect';

/**
 * The functions of `Effect` that run an effect per element or a number of times and take a `concurrency`, by the
 * message a call without one earns; `Effect.forEach` and `Effect.all` are `effecttsgo/missing-concurrency-option`'s.
 */
const ITERATIONS = HashMap.make([FILTER, 'missingConcurrency'], ['Effect.filterMapEffect', 'missingOrderedConcurrency'], ['Effect.partition', 'missingConcurrency'], [REPLICATION, 'missingConcurrency'], ['Effect.validate', 'missingConcurrency']);

/**
 * The options of an iteration, as the file shows them: `Absent` where the call passes none, `Written` where it passes
 * an object of the file, and `Unseen` where it passes, or may pass, a value the file does not show.
 */
type PassedOptions = Data.TaggedEnum<{
  readonly Absent: {
    readonly last: ESTree.Argument;
  };
  readonly Unseen: {
    readonly [Key in never]: never;
  };
  readonly Written: {
    readonly options: ESTree.ObjectExpression;
  };
}>;

/**
 * Constructors and the exhaustive matcher for {@link PassedOptions}.
 */
const { $match: matchPassedOptions, Absent, Unseen, Written } = Data.taggedEnum<PassedOptions>();

/**
 * What an argument stands for: what the `const` of the file it names holds, else itself.
 */
const written = (references: References, argument: ESTree.Node): ESTree.Node => {
  return Option.getOrElse(namedDefinition(references.sourceCode, argument), () => {
    return unwrapSyntax(argument);
  });
};

/**
 * Whether a call is used as an effect, which a data-last call, a function, cannot be: it is yielded, or piped.
 */
const isUsedAsEffect = (references: References, call: ESTree.CallExpression): boolean => {
  const { parent } = call;

  return Match.value(parent).pipe(
    Match.discriminator('type')('YieldExpression', ({ delegate }) => {
      return delegate;
    }),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return object === call;
    }),
    Match.discriminator('type')('CallExpression', (outer) => {
      return Option.exists(pipeCall(references, outer), ({ value }) => {
        return value === call;
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an argument, by what it stands for, comes right before the options and is none itself: a function, an effect
 * or a count.
 */
const precedesOptions = (references: References, argument: ESTree.Node): boolean => {
  const value = written(references, argument);

  if (isRuntimeFunction(value) || value.type === 'Literal') {
    return true;
  }

  return isSurelyEffect(references, value);
};

/**
 * Whether the file shows that the first argument of a call is what it iterates: a list, or the effect of a replication.
 * An effectful function is no such effect: it comes first in the data-last form.
 */
const startsWithSubject = (references: References, call: ESTree.CallExpression, first: ESTree.Argument): boolean => {
  if (!isReferenceTo(references, call.callee, [REPLICATION])) {
    return isKnownArray(references.sourceCode, first, ARRAY_BY_LOCAL_EVIDENCE);
  }

  return isSurelyEffect(references, written(references, first));
};

/**
 * Whether the file shows that a call of two arguments is the data-first form, whose options would come third: the
 * second is no options object ({@link precedesOptions}), the first is what the call iterates, or the call is used as an
 * effect.
 */
const isDataFirst = (references: References, call: ESTree.CallExpression, [first, second]: readonly [ESTree.Argument, ESTree.Argument]): boolean => {
  if (precedesOptions(references, second) || isUsedAsEffect(references, call)) {
    return true;
  }

  return startsWithSubject(references, call, first);
};

/**
 * The options of a call whose last argument is no object of the file. A step of a pipe takes its options second, and
 * any other call where {@link isDataFirst} does not show the data-first form may.
 */
const unwrittenOptions = (references: References, call: ESTree.CallExpression, last: ESTree.Argument): PassedOptions => {
  if (Predicate.isTupleOf(call.arguments, 1)) {
    return Absent({
      last,
    });
  }

  if (!Predicate.isTupleOf(call.arguments, 2) || Option.isSome(previousStep(references, call))) {
    return Unseen();
  }

  if (!isDataFirst(references, call, call.arguments)) {
    return Unseen();
  }

  return Absent({
    last,
  });
};

/**
 * The options a call of an iteration passes. A spread argument may hold them.
 */
const passedOptions = (references: References, call: ESTree.CallExpression): PassedOptions => {
  const isSpread = Array.some(call.arguments, ({ type }) => {
    return type === 'SpreadElement';
  });

  return Option.match(isSpread ? Option.none<ESTree.Argument>() : Array.last(call.arguments), {
    onNone: Unseen,
    onSome: (last) => {
      return Match.value(written(references, last)).pipe(
        Match.discriminator('type')('ObjectExpression', (options) => {
          return Written({
            options,
          });
        }),
        Match.orElse(() => {
          return unwrittenOptions(references, call, last);
        }),
      );
    },
  });
};

/**
 * Whether a call that passes no options runs effects. `Effect.filter` does where its predicate, the last argument,
 * shows that it returns one; with options it always does, since only the form with an effectful predicate takes them.
 */
const runsEffects = (references: References, call: ESTree.CallExpression, last: ESTree.Argument): boolean => {
  return !isReferenceTo(references, call.callee, [FILTER]) || isEffectful(references, last);
};

/**
 * Whether options leave the concurrency out: no property is it, or may hold it, as a spread may.
 */
const leavesConcurrencyOut = ({ properties }: ESTree.ObjectExpression): boolean => {
  return !Array.some(properties, (property) => {
    return mayHoldOption(property, 'concurrency');
  });
};

/**
 * What the fix of a report does: it writes the default out, or nothing.
 */
type Repair = (fixer: Fixer) => Fix | null;

/**
 * The fix that writes the default out after the last argument of a call that passes no options.
 */
const defaultAfter = (last: ESTree.Argument): Repair => {
  return (fixer) => {
    return fixer.insertTextAfter(last, ', {\n  concurrency: 1,\n}');
  };
};

/**
 * The fix a call that says no concurrency is reported with, which does nothing where the call passes options. None for
 * a call that says one, or may, and for one that runs no effect: these are not reported.
 */
const repairOf = (references: References, call: ESTree.CallExpression): Option.Option<Repair> => {
  return matchPassedOptions(passedOptions(references, call), {
    Absent: ({ last }) => {
      return Option.liftPredicate(defaultAfter(last), () => {
        return runsEffects(references, call, last);
      });
    },
    Unseen: () => {
      return Option.none<Repair>();
    },
    Written: ({ options }) => {
      return Option.liftPredicate<Repair>(Function.constNull, () => {
        return leavesConcurrencyOut(options);
      });
    },
  });
};

/**
 * The message a function named by its path earns, when it is one of the {@link ITERATIONS}.
 */
const messageFor = (path: string): Option.Option<string> => {
  return HashMap.get(ITERATIONS, path);
};

/**
 * Requires a `concurrency` in the options of the functions of `Effect` that run an effect per element, or one effect a
 * number of times, as `effecttsgo/missing-concurrency-option` does for `Effect.forEach` and `Effect.all`: without it
 * the effects run one after another, and a reader cannot tell a choice from an oversight. The fix writes the default
 * out, one at a time, so it changes nothing but what the call says.
 *
 * It reports only what the file shows, since a report it is not sure of would ask for options an overload does not
 * take. Left out on purpose:
 *
 * - `Effect.filter` with a predicate the file does not show, an imported function, a parameter or a method: a predicate
 *   that returns a plain boolean runs no effect. A function of the file and a call of the `fileSystem` service are
 *   followed.
 * - Two arguments the file shows neither of, in a call that is neither yielded nor piped: they may be the function and
 *   the options of the data-last form.
 * - An alias or a destructuring of the function, which no rule that resolves names follows; `house/no-rename-alias`
 *   reports a module-level alias itself.
 */
export const requireIterationConcurrency = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const path = referencePath(references, node.callee);
        const messageId = Option.flatMap(path, messageFor);

        if (Option.isNone(path) || Option.isNone(messageId)) {
          return;
        }

        const repair = repairOf(references, node);

        if (Option.isSome(repair)) {
          context.report({
            data: {
              iteration: path.value,
            },
            fix: repair.value,
            messageId: messageId.value,
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a concurrency option on Effect.filter with an effectful predicate, filterMapEffect, partition, validate and replicateEffect, which run one after another without it.',
    },
    fixable: 'code',
    messages: {
      missingConcurrency: '`{{iteration}}` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time, a number for that many at once.',
      missingOrderedConcurrency:
        '`{{iteration}}` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time. With more at once it collects the results in the order they complete, not in that of the elements.',
    },
    type: 'suggestion',
  },
});
