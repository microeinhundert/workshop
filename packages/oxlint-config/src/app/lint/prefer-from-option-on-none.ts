import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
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
 * Whether a failure's mapping visibly ignores the `NoSuchElementError` it is given: an
 * inline function of no parameters. One with a parameter keeps it as the cause, and one by
 * name or by a call (`Effect.mapError(failure)`) may read it, which the syntax tree cannot
 * tell; `Effect.fromOption` calls its failure with no argument, so neither has its form.
 */
const ignoresCause = (node: ESTree.Node) => {
  const mapping = unwrapSyntax(node);

  if (mapping.type !== 'ArrowFunctionExpression' && mapping.type !== 'FunctionExpression') {
    return false;
  }

  return !Array.isReadonlyArrayNonEmpty(mapping.params);
};

/**
 * Whether a step of a pipe maps the failure with one inline function that ignores the `NoSuchElementError`:
 * `Effect.mapError(() => failure)` or `Effect.mapErrorEager(() => failure)`.
 */
const isFailureMapStep = (references: References, node: ESTree.Node) => {
  const step = unwrapSyntax(node);

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (!hasOneArgument(step) || !isReferenceTo(references, step.callee, FAILURE_MAPS)) {
    return false;
  }

  return Array.every(step.arguments, ignoresCause);
};

/**
 * Whether a pipe maps the failure of a bare conversion right after it: the value
 * converted and the first step a map, or a conversion step followed by a map.
 */
const mapsConversionInPipe = (references: References, call: ESTree.CallExpression) => {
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

  if (!ignoresCause(mapping)) {
    return false;
  }

  return isBareConversion(references, converted);
};

/**
 * The function that matches an `Option`'s cases.
 */
const OPTION_MATCH = ['Option.match'];

/**
 * The function that fails an effect.
 */
const FAIL = ['Effect.fail'];

/**
 * The function that succeeds an effect.
 */
const SUCCEED = ['Effect.succeed'];

/**
 * Whether an expression calls one of the named functions.
 */
const callsTo = (references: References, names: readonly string[]) => {
  return (node: ESTree.Node) => {
    const expression = unwrapSyntax(node);

    return expression.type === 'CallExpression' && isReferenceTo(references, expression.callee, names);
  };
};

/**
 * The inline function an expression is, if it is one.
 */
const inlineFunction = (node: ESTree.Node) => {
  const expression = unwrapSyntax(node);

  if (expression.type !== 'ArrowFunctionExpression' && expression.type !== 'FunctionExpression') {
    return Option.none();
  }

  return Option.some(expression);
};

/**
 * Whether an `onNone` case only fails: an inline function of no parameters returning `Effect.fail(…)`.
 */
const failsOnly = (references: References, node: ESTree.Node) => {
  return Option.exists(inlineFunction(node), (lambda) => {
    if (Array.isReadonlyArrayNonEmpty(lambda.params)) {
      return false;
    }

    return Option.exists(returnedExpression(lambda), callsTo(references, FAIL));
  });
};

/**
 * Whether an expression is `Effect.succeed(name)` of the given name alone.
 */
const succeedsWith = (references: References, name: string) => {
  return (node: ESTree.Node) => {
    const expression = unwrapSyntax(node);

    if (expression.type !== 'CallExpression' || !callsTo(references, SUCCEED)(expression)) {
      return false;
    }

    const callArguments = expression.arguments;

    if (!Predicate.isTupleOf(callArguments, 1)) {
      return false;
    }

    const [argument] = callArguments;

    return argument.type === 'Identifier' && argument.name === name;
  };
};

/**
 * Whether an `onSome` case only succeeds with the value: `Effect.succeed`
 * itself, or an inline function returning `Effect.succeed` of its one parameter.
 */
const succeedsOnly = (references: References, node: ESTree.Node) => {
  if (isReferenceTo(references, unwrapSyntax(node), SUCCEED)) {
    return true;
  }

  return Option.exists(inlineFunction(node), (lambda) => {
    const parameters = lambda.params;

    if (!Predicate.isTupleOf(parameters, 1)) {
      return false;
    }

    const [parameter] = parameters;

    if (parameter.type !== 'Identifier') {
      return false;
    }

    return Option.exists(returnedExpression(lambda), succeedsWith(references, parameter.name));
  });
};

/**
 * The value of the case of the given name in an object of cases.
 */
const caseNamed = (cases: ESTree.ObjectExpression, name: string) => {
  return Array.findFirst(cases.properties, (property) => {
    if (property.type !== 'Property' || !Option.contains(staticKeyName(property), name)) {
      return Option.none();
    }

    return Option.some(property.value);
  });
};

/**
 * Whether an object of cases holds an `onNone` that only fails and an `onSome` that only succeeds with the value.
 */
const convertsByHand = (references: References, cases: ESTree.ObjectExpression) => {
  const failing = Option.exists(caseNamed(cases, 'onNone'), (node) => {
    return failsOnly(references, node);
  });

  if (!failing) {
    return false;
  }

  return Option.exists(caseNamed(cases, 'onSome'), (node) => {
    return succeedsOnly(references, node);
  });
};

/**
 * Whether a call is an `Option.match`, data-first or data-last, whose `onNone` only fails and whose `onSome` only
 * succeeds with the value: `Effect.fromOption(option, () => failure)` written by hand.
 */
const matchesFromOption = (references: References, call: ESTree.CallExpression) => {
  if (!isReferenceTo(references, call.callee, OPTION_MATCH)) {
    return false;
  }

  return Option.exists(Array.last(call.arguments), (last) => {
    const cases = unwrapSyntax(last);

    return cases.type === 'ObjectExpression' && convertsByHand(references, cases);
  });
};

/**
 * Requires the failure of an empty `Option` turned into an effect to be given to `Effect.fromOption` itself
 * (`Effect.fromOption(option, () => failure)`, or `Effect.fromOption(() => failure)` as a pipe step) instead of failing
 * with `NoSuchElementError` and mapping it away with `Effect.mapError(() => failure)` right after. A mapping with a
 * parameter, by name or by a call may read the `NoSuchElementError` as its cause and is left alone. An `Option.match`
 * whose `onNone` only fails and whose `onSome` only succeeds with the value is the same conversion by hand.
 */
export const preferFromOptionOnNone = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (matchesFromOption(references, node)) {
          context.report({
            messageId: 'fromOptionOverMatch',
            node,
          });

          return;
        }

        if (!mapsConversion(references, node) && !mapsConversionInPipe(references, node)) {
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
      description: "Require the failure of an empty `Option` as `Effect.fromOption`'s second argument, not an `Effect.mapError` of its `NoSuchElementError` or an `Option.match` that fails on none and succeeds with the value.",
    },
    messages: {
      fromOptionOnNone: 'Give the failure of an empty `Option` to `Effect.fromOption(option, () => failure)` (`Effect.fromOption(() => failure)` as a pipe step), not an `Effect.mapError` of the `NoSuchElementError` it fails with otherwise.',
      fromOptionOverMatch: 'Turn the `Option` into an effect with `Effect.fromOption(option, () => failure)`, not an `Option.match` whose `onNone` only fails and whose `onSome` only succeeds with the value.',
    },
    type: 'suggestion',
  },
});
