import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type FunctionLike, isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { type Keyed, staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions whose callback receives the failure and returns the new failure (`mapError`) or an effect that fails
 * with it (`catch`, `catchTag`).
 */
const FAILURE_HANDLERS = ['Effect.catch', 'Effect.catchTag', 'Effect.mapError'];

/**
 * The functions that take an object of handlers: `Effect.mapBoth`'s `onFailure`, and `Effect.catchTags`' handler per tag.
 */
const HANDLER_OBJECTS = ['Effect.catchTags', 'Effect.mapBoth'];

/**
 * The callee of `Effect.fail(…)`, which wraps the failure a handler returns.
 */
const FAILING_CONSTRUCTORS = ['Effect.fail'];

/**
 * Whether a function takes no parameters.
 */
const takesNoParameters = ({ params }: FunctionLike): boolean => {
  return Array.isReadonlyArrayEmpty(params);
};

/**
 * Whether a property key is `onFailure`.
 */
const isOnFailure = ({ computed, key }: Keyed): boolean => {
  return Option.contains(
    staticKeyName({
      computed,
      key,
    }),
    'onFailure',
  );
};

/**
 * Whether a call of an object-taking function reads its handler from the property: for `Effect.mapBoth` only
 * `onFailure`, for `Effect.catchTags` any.
 */
const isFailureProperty = (references: References, call: ESTree.CallExpression, property: Keyed): boolean => {
  return !isReferenceTo(references, call.callee, ['Effect.mapBoth']) || isOnFailure(property);
};

/**
 * The function a property of a handler object holds.
 */
const propertyFunction = (references: References, call: ESTree.CallExpression, property: ESTree.Node): Option.Option<FunctionLike> => {
  return pipe(
    Option.liftPredicate(property, isNodeOfType('Property')),
    Option.filter((candidate) => {
      return isFailureProperty(references, call, candidate);
    }),
    Option.map(({ value }) => {
      return unwrapSyntax(value);
    }),
    Option.filter(isFunctionLike),
  );
};

/**
 * The failure handlers a call is given: its function arguments, or for an object-taking function the functions of its
 * object arguments.
 */
const handlerFunctions = (references: References, call: ESTree.CallExpression): readonly FunctionLike[] => {
  const isHandlerObject = isReferenceTo(references, call.callee, HANDLER_OBJECTS);

  return Array.flatMap(call.arguments, (argument): readonly FunctionLike[] => {
    const unwrapped = unwrapSyntax(argument);

    if (isHandlerObject) {
      return Match.value(unwrapped).pipe(
        Match.discriminator('type')('ObjectExpression', ({ properties }) => {
          return Array.getSomes(
            Array.map(properties, (property) => {
              return propertyFunction(references, call, property);
            }),
          );
        }),
        Match.orElse(Function.constant([])),
      );
    }

    return Array.filter([unwrapped], isFunctionLike);
  });
};

/**
 * The expressions a function hands back: an arrow's expression body, or the argument of each `return` directly in its
 * block, not those of nested functions.
 */
const returnedExpressions = (handler: FunctionLike): readonly ESTree.Node[] => {
  const { body } = handler;

  return Match.value(body).pipe(
    Match.when(Predicate.isNullish, Function.constant([])),
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.getSomes(
        Array.map(block.body, (statement) => {
          return pipe(
            Option.liftPredicate(statement, isNodeOfType('ReturnStatement')),
            Option.flatMap(({ argument }) => {
              return Option.fromNullishOr(argument);
            }),
          );
        }),
      );
    }),
    Match.orElse((expression) => {
      return [expression];
    }),
  );
};

/**
 * The failure a returned expression carries: the argument of `Effect.fail(…)`, or the expression itself.
 */
const failureOf = (references: References, returned: ESTree.Node): ESTree.Node => {
  const unwrapped = unwrapSyntax(returned);

  return pipe(
    Option.liftPredicate(unwrapped, isNodeOfType('CallExpression')),
    Option.filter(({ callee }) => {
      return isReferenceTo(references, callee, FAILING_CONSTRUCTORS);
    }),
    Option.flatMap(({ arguments: passed }) => {
      return Array.head(passed);
    }),
    Option.map(unwrapSyntax),
    Option.getOrElse(Function.constant(unwrapped)),
  );
};

/**
 * Whether an expression builds a value from an object, as `Failure.make({ … })` or `new Failure({ … })`.
 */
const isConstructionFromObject = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('NewExpression', ({ arguments: passed }) => {
      return Option.exists(Array.head(passed), isNodeOfType('ObjectExpression'));
    }),
    Match.discriminator('type')('CallExpression', ({ arguments: passed, callee }) => {
      return (
        Option.exists(Array.head(passed), isNodeOfType('ObjectExpression')) &&
        Option.exists(Option.liftPredicate(unwrapSyntax(callee), isNodeOfType('MemberExpression')), (member) => {
          return isMemberNamed(member, 'make');
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a handler takes no parameter and builds a failure from an object.
 */
const discardsFailure = (references: References, handler: FunctionLike): boolean => {
  return (
    takesNoParameters(handler) &&
    Array.some(returnedExpressions(handler), (returned) => {
      return isConstructionFromObject(failureOf(references, returned));
    })
  );
};

/**
 * Rejects a failure handler of `Effect.mapError`, `Effect.mapBoth` (`onFailure`), `Effect.catch`, `Effect.catchTag` and
 * `Effect.catchTags` that takes no parameter and returns a failure built with `X.make({ … })` or `new X({ … })`
 * (directly or as `Effect.fail(…)`): the failure it handles is thrown away, so the new one cannot name it as its
 * `cause`. Only the handler's own returned expressions are looked at; a failure built in a nested function, or from a
 * handler that takes the failure, is left alone.
 */
export const noDiscardedFailureCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const isHandlerCall = isReferenceTo(references, node.callee, [...FAILURE_HANDLERS, ...HANDLER_OBJECTS]);

        if (!isHandlerCall) {
          return;
        }

        Array.forEach(handlerFunctions(references, node), (handler) => {
          if (discardsFailure(references, handler)) {
            context.report({
              messageId: 'discardedCause',
              node: handler,
            });
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a failure handler without parameters that builds a new failure, which discards the failure it handles instead of passing it as `cause`.',
    },
    messages: {
      discardedCause: "This failure handler takes no parameter, so the failure it maps is discarded. Take the failure as a parameter and pass it as the new failure's `cause`.",
    },
    type: 'problem',
  },
});
