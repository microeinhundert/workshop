import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that turns an `Option` into an effect.
 */
const FROM_OPTION = ['Effect.fromOption'];

/**
 * The functions that map an effect's failure.
 */
const FAILURE_MAPS = ['Effect.mapError', 'Effect.mapErrorEager'];

/**
 * Whether a call takes exactly one argument.
 */
const hasOneArgument = (call: ESTree.CallExpression) => {
  return call.arguments.length === 1;
};

/**
 * Whether an expression is an option turned into an effect that fails with `NoSuchElementError`:
 * `Effect.fromOption(option)`, one argument, data-first.
 */
const isBareConversion = (references: References, node: ESTree.Node) => {
  const expression = unwrapSyntax(node);

  if (expression.type !== 'CallExpression') {
    return false;
  }

  return hasOneArgument(expression) && isReferenceTo(references, expression.callee, FROM_OPTION);
};

/**
 * Whether a step of a pipe is `Effect.fromOption` itself, which turns the piped option into such an effect.
 */
const isConversionStep = (references: References, node: ESTree.Node) => {
  return isReferenceTo(references, unwrapSyntax(node), FROM_OPTION);
};

/**
 * Whether a failure's mapping reads the `NoSuchElementError` it is given: an inline function with a parameter, which
 * keeps it as the cause and has no `Effect.fromOption` form.
 */
const readsCause = (node: ESTree.Node) => {
  const mapping = unwrapSyntax(node);

  if (mapping.type !== 'ArrowFunctionExpression' && mapping.type !== 'FunctionExpression') {
    return false;
  }

  return Array.isReadonlyArrayNonEmpty(mapping.params);
};

/**
 * Whether a step of a pipe maps the failure with one function that ignores the `NoSuchElementError`:
 * `Effect.mapError(f)` or `Effect.mapErrorEager(f)`.
 */
const isFailureMapStep = (references: References, node: ESTree.Node) => {
  const step = unwrapSyntax(node);

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (!hasOneArgument(step) || !isReferenceTo(references, step.callee, FAILURE_MAPS)) {
    return false;
  }

  return Array.every(step.arguments, Predicate.not(readsCause));
};

/**
 * Whether a pipe maps the failure of a bare conversion right after it: the value converted and the first step a map,
 * or a conversion step followed by a map.
 */
const pipeMapsConversion = (references: References, call: ESTree.CallExpression) => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    const pairs = Array.zip(Array.prepend(steps, value), steps);

    return Array.some(pairs, ([step, next], index) => {
      const converts = index === 0 ? isBareConversion(references, step) : isConversionStep(references, step);

      if (!converts) {
        return false;
      }

      return isFailureMapStep(references, next);
    });
  });
};

/**
 * Whether a call maps the failure of a bare conversion data-first: `Effect.mapError(Effect.fromOption(option), f)`.
 */
const mapsConversion = (references: References, call: ESTree.CallExpression) => {
  const callArguments = call.arguments;

  if (!isReferenceTo(references, call.callee, FAILURE_MAPS) || !Predicate.isTupleOf(callArguments, 2)) {
    return false;
  }

  const [converted, mapping] = callArguments;

  if (readsCause(mapping)) {
    return false;
  }

  return isBareConversion(references, converted);
};

/**
 * Requires the failure of an empty `Option` turned into an effect to be given to `Effect.fromOption` itself
 * (`Effect.fromOption(option, () => failure)`, or `Effect.fromOption(() => failure)` as a pipe step) instead of failing
 * with `NoSuchElementError` and mapping it away with `Effect.mapError` right after. A mapping that reads the
 * `NoSuchElementError` (an inline function with a parameter) keeps it as the cause and is left alone.
 */
export const preferFromOptionOnNone = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!mapsConversion(references, node) && !pipeMapsConversion(references, node)) {
          return;
        }

        context.report({
          messageId: 'fromOptionOnNone',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Require the failure of an empty `Option` as `Effect.fromOption`'s second argument, not an `Effect.mapError` of its `NoSuchElementError`.",
    },
    messages: {
      fromOptionOnNone: 'Give the failure of an empty `Option` to `Effect.fromOption(option, () => failure)` (`Effect.fromOption(() => failure)` as a pipe step), not an `Effect.mapError` of the `NoSuchElementError` it fails with otherwise.',
    },
    type: 'suggestion',
  },
});
