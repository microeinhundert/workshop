import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { callReturnsOptionFunction, isOptionExpression, OPTION_FUNCTIONS } from '../../shared/lib/effect/option-values.ts';
import { pipedSteps, previousStep } from '../../shared/lib/effect/pipe-calls.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References, typeReferences } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { variableTypeAnnotation } from '../../shared/lib/variable-bindings.ts';

/**
 * The functions of `effect`'s `Array` module that return an `Option`: the element a read or a search finds.
 */
const ARRAY_SEARCHES: readonly string[] = ['Array.findFirst', 'Array.findFirstIndex', 'Array.findLast', 'Array.findLastIndex', 'Array.get', 'Array.head', 'Array.last'];

/**
 * Whether a pipe step gives an `Option`: a function of `Option` or a search of `Array`, passed by reference or called
 * in its data-last form.
 */
const isOptionStep = (references: References, step: ESTree.Node): boolean => {
  return Match.value(step).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return callReturnsOptionFunction(references, call) || isReferenceTo(references, call.callee, ARRAY_SEARCHES);
    }),
    Match.orElse((node) => {
      return isReferenceTo(references, node, [...OPTION_FUNCTIONS, ...ARRAY_SEARCHES]);
    }),
  );
};

/**
 * Whether an expression is an `Option` as it stands: an expression of the `Option` module, a search of an array, or a
 * pipe that ends in either.
 */
const isWrittenOption = (references: References, expression: ESTree.Node): boolean => {
  if (isOptionExpression(references, expression)) {
    return true;
  }

  return Option.exists(Option.liftPredicate(expression, isNodeOfType('CallExpression')), (call) => {
    if (isReferenceTo(references, call.callee, ARRAY_SEARCHES)) {
      return true;
    }

    return Option.exists(Array.last(pipedSteps(references, call)), (step) => {
      return isOptionStep(references, step);
    });
  });
};

/**
 * Whether a binding is annotated `Option.Option<…>`.
 */
const isAnnotatedOption = (references: References, variable: Variable): boolean => {
  return pipe(
    variableTypeAnnotation(references.sourceCode, variable),
    Option.map(({ typeAnnotation }) => {
      return typeAnnotation;
    }),
    Option.filter(isNodeOfType('TSTypeReference')),
    Option.exists(({ typeName }) => {
      return isReferenceTo(typeReferences(references), typeName, ['Option.Option']);
    }),
  );
};

/**
 * Whether the file shows a value is an `Option`: written so, a `const` of one, or a binding annotated as one.
 */
const isKnownOption = (references: References, node: ESTree.Node): boolean => {
  if (isWrittenOption(references, node)) {
    return true;
  }

  const binding = Option.flatMap(Option.liftPredicate(node, isNodeOfType('Identifier')), (identifier) => {
    return resolveVariable(references.sourceCode, identifier);
  });

  return Option.exists(binding, (variable) => {
    if (isAnnotatedOption(references, variable)) {
      return true;
    }

    return Option.exists(stableConstInitializer(variable), (initializer) => {
      return isWrittenOption(references, initializer);
    });
  });
};

/**
 * The `Option` a call iterates, where the file shows that it is one: what a pipe runs before the call, or in the
 * data-first form its first argument.
 */
const iteratedOption = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return Option.match(previousStep(references, call), {
    onNone: () => {
      return Option.filter(Array.head(call.arguments), (subject) => {
        return Predicate.isTupleOfAtLeast(call.arguments, 2) && isKnownOption(references, subject);
      });
    },
    onSome: (before) => {
      return Option.liftPredicate(before, () => {
        return isKnownOption(references, before) || isOptionStep(references, before);
      });
    },
  });
};

/**
 * Bans `Effect.forEach` over an `Option`. An `Option` is iterable so that `yield*` can read it, and it yields itself:
 * the call type-checks and runs its function once, for a `None` too, on the `Option` rather than on its value. The rule
 * sees an `Option` built in place, a `const` of one and a binding annotated `Option.Option<…>`, as the subject of the
 * data-first call or as what a pipe hands it; a value whose type comes from another module is not found.
 */
export const noOptionIteration = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Effect.forEach'])) {
          return;
        }

        const subject = iteratedOption(references, node);

        if (Option.isSome(subject)) {
          context.report({
            messageId: 'optionIterated',
            node: subject.value,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Effect.forEach over an Option, which iterates the Option itself and not its value.',
    },
    messages: {
      optionIterated:
        '`Effect.forEach` iterates an `Option` as one element, the `Option` itself, so its function runs once for a `None` too and never gets the value. Run an effect on the value of a `Some` with `Effect.transposeOption(Option.map(option, f))`, or `Option.match` with `Effect.void` for the `None`.',
    },
    type: 'problem',
  },
});
