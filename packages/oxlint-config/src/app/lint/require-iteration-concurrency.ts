import { Array, Function, HashMap, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

import { mayHoldOption } from '../../shared/lib/child-process-options.ts';
import { isNoEffect, isSurelyEffect } from '../../shared/lib/effect-values.ts';
import { isNodeOfType, isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { previousStep } from '../../shared/lib/pipe-calls.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { returnedExpressions } from '../../shared/lib/result-functions.ts';

/**
 * The function that also filters with a plain predicate, which runs no effect and takes no options.
 */
const FILTER = 'Effect.filter';

/**
 * The functions of `Effect` that run an effect per element or a number of times and take a `concurrency`, by the
 * message a call without one earns; `Effect.forEach` and `Effect.all` are `effecttsgo/missing-concurrency-option`'s.
 */
const ITERATIONS = HashMap.make(
  [FILTER, 'missingFilterConcurrency'],
  ['Effect.filterMapEffect', 'missingOrderedConcurrency'],
  ['Effect.partition', 'missingConcurrency'],
  ['Effect.replicateEffect', 'missingConcurrency'],
  ['Effect.validate', 'missingConcurrency'],
);

/**
 * How many arguments the data-first form takes before its options: the elements and the function, or the effect and
 * the count.
 */
const BEFORE_OPTIONS = 2;

/**
 * What a rule run reads a call through.
 */
interface Scope {
  readonly context: Context;
  readonly references: References;
}

/**
 * A call of one of the {@link ITERATIONS}: its path and the message it earns without a concurrency.
 */
interface Iteration {
  readonly call: ESTree.CallExpression;
  readonly message: string;
  readonly path: string;
}

/**
 * The iteration a call is, if it is one.
 */
const iterationOf = ({ references }: Scope, call: ESTree.CallExpression): Option.Option<Iteration> => {
  return Option.flatMap(referencePath(references, call.callee), (path) => {
    return Option.map(HashMap.get(ITERATIONS, path), (message) => {
      return {
        call,
        message,
        path,
      };
    });
  });
};

/**
 * Whether a call has more arguments than come before its options: the data-first form has two of them, a step of a pipe
 * one, its subject being the piped value.
 */
const passesOptions = ({ references }: Scope, call: ESTree.CallExpression): boolean => {
  const before = Option.isSome(previousStep(references, call)) ? BEFORE_OPTIONS - 1 : BEFORE_OPTIONS;

  return call.arguments.length > before;
};

/**
 * Whether a call says its concurrency, or may: its last argument is an object with the option or a spread, or options
 * the rule cannot see into.
 */
const saysConcurrency = (scope: Scope, { call }: Iteration): boolean => {
  return Option.exists(Array.last(call.arguments), (last) => {
    if (!isNodeOfType('ObjectExpression')(last)) {
      return passesOptions(scope, call);
    }

    return Array.some(last.properties, (property) => {
      return mayHoldOption(property, 'concurrency');
    });
  });
};

/**
 * Whether a predicate returns an effect for sure: a call of `Effect.fn`, or a function one of whose returns is an
 * effect.
 */
const isEffectful = ({ context, references }: Scope, predicate: ESTree.Node): boolean => {
  const values = isRuntimeFunction(predicate) ? returnedExpressions(context.sourceCode, predicate) : [predicate];

  return Array.some(values, (value) => {
    return isSurelyEffect(references, value);
  });
};

/**
 * Whether a call filters with an inline predicate that cannot return an effect.
 */
const filtersPlainly = ({ context, references }: Scope, { call, path }: Iteration): boolean => {
  if (path !== FILTER) {
    return false;
  }

  return pipe(
    Array.last(call.arguments),
    Option.filter(isRuntimeFunction),
    Option.exists((predicate) => {
      return Array.every(returnedExpressions(context.sourceCode, predicate), (value) => {
        return isNoEffect(references, value);
      });
    }),
  );
};

/**
 * Whether the syntax tells that a call takes its options right after its last argument, so that writing them there
 * compiles. A name as the last of two arguments may be the options of the data-last form already, and a predicate that
 * may return a plain boolean takes none.
 */
const takesOptionsNext = (scope: Scope, { call, path }: Iteration, last: ESTree.Argument): boolean => {
  if (isEffectful(scope, last)) {
    return true;
  }

  if (path === FILTER) {
    return false;
  }

  if (isRuntimeFunction(last) || last.type === 'Literal') {
    return true;
  }

  return Predicate.isTupleOf(call.arguments, 1);
};

/**
 * The fix that writes the default out after the last argument; none where that might not compile.
 */
const defaultWritten = (scope: Scope, iteration: Iteration) => {
  return (fixer: Fixer) => {
    return pipe(
      Array.last(iteration.call.arguments),
      Option.filter(Predicate.not(isNodeOfType('ObjectExpression'))),
      Option.filter((last) => {
        return takesOptionsNext(scope, iteration, last);
      }),
      Option.match({
        onNone: Function.constNull,
        onSome: (last) => {
          return fixer.insertTextAfter(last, ', {\n  concurrency: 1,\n}');
        },
      }),
    );
  };
};

/**
 * Requires a `concurrency` in the options of the functions of `Effect` that run an effect per element, or one effect a
 * number of times, as `effecttsgo/missing-concurrency-option` does for `Effect.forEach` and `Effect.all`: without it
 * the effects run one after another, and a reader cannot tell a choice from an oversight. The fix writes the default
 * out, one at a time, so it changes nothing but what the call says; it is offered only where the syntax tells that the
 * options go after the last argument. `Effect.filter` with an inline predicate that returns a plain boolean runs no
 * effect and is left alone.
 */
export const requireIterationConcurrency = defineRule({
  create: (context) => {
    const scope: Scope = {
      context,
      references: packageAndGlobalReferences(context.sourceCode, 'effect'),
    };

    return {
      CallExpression: (call) => {
        const iteration = iterationOf(scope, call);

        if (Option.isNone(iteration) || saysConcurrency(scope, iteration.value) || filtersPlainly(scope, iteration.value)) {
          return;
        }

        context.report({
          data: {
            iteration: iteration.value.path,
          },
          fix: defaultWritten(scope, iteration.value),
          messageId: iteration.value.message,
          node: call,
        });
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
      missingFilterConcurrency:
        '`{{iteration}}` runs an effectful predicate on one element after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time, a number for that many at once. A predicate that returns a plain boolean runs no effect and takes no options: filter with `Array.filter`.',
      missingOrderedConcurrency:
        '`{{iteration}}` runs its effects one after another unless told otherwise, and this call does not say that it means to. Pass `concurrency` in its options: `{ concurrency: 1 }` for one at a time. With more at once it collects the results in the order they complete, not in that of the elements.',
    },
    type: 'suggestion',
  },
});
