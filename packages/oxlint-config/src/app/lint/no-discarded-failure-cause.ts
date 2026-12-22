import { Array, Function, HashSet, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from '../../shared/lib/called-definition.ts';
import { droppedThrow } from '../../shared/lib/dropped-throws.ts';
import { isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { previousStep } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpressions } from '../../shared/lib/result-functions.ts';
import { type Keyed, staticKeyName } from '../../shared/lib/static-name.ts';
import { BROAD_EFFECT_CATCH_METHODS, isStringLiteral } from '../../shared/lib/tagged-values.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { readsNoParameter } from '../../shared/lib/unread-parameters.ts';

/**
 * The functions whose callback receives the failure and returns the new failure (`mapError`, and the `onError` argument
 * of `Stream.fromAsyncIterable`) or an effect that fails with it (`catch`, `catchIf`, `catchFilter`, `catchCause`,
 * `catchTag`, `catchReason`).
 */
const FAILURE_HANDLERS = [...BROAD_EFFECT_CATCH_METHODS, 'Effect.catchCause', 'Effect.catchReason', 'Effect.catchTag', 'Effect.mapError', 'Effect.mapErrorEager', 'Stream.fromAsyncIterable', 'Stream.mapError'];

/**
 * The tags of failures that carry nothing to keep as a `cause`.
 */
const EMPTY_FAILURE_TAGS = HashSet.make('NoSuchElementError', 'TimeoutError');

/**
 * The constructors of an effect that fails with nothing to keep: a missing value (`NoSuchElementError`).
 */
const MISSING_VALUE_CONSTRUCTORS = ['Effect.fromNullishOr', 'Effect.fromOption'];

/**
 * The functions that take a handler per tag or reason, and after them one for the failures those leave.
 */
const HANDLER_TABLES = ['Effect.catchReasons', 'Effect.catchTags'];

/**
 * The functions that take an object of handlers: the {@link HANDLER_TABLES}, and those of {@link FAILURE_PROPERTIES}.
 */
const HANDLER_OBJECTS = [...HANDLER_TABLES, 'Effect.mapBoth', 'Effect.matchCauseEffect', 'Effect.matchEffect', 'Effect.try', 'Effect.tryPromise', 'Result.try', 'Stream.fromReadableStream'];

/**
 * The functions that take an object of handlers whose failure handler is one property.
 */
const FAILURE_PROPERTIES: readonly {
  readonly callees: readonly string[];
  readonly name: string;
}[] = [
  {
    callees: ['Effect.mapBoth', 'Effect.matchCauseEffect', 'Effect.matchEffect'],
    name: 'onFailure',
  },
  {
    callees: ['Effect.try', 'Effect.tryPromise', 'Result.try'],
    name: 'catch',
  },
  {
    callees: ['Stream.fromReadableStream'],
    name: 'onError',
  },
];

/**
 * Whether a property key is the given name.
 */
const isKeyNamed = ({ computed, key }: Keyed, name: string): boolean => {
  return Option.contains(
    staticKeyName({
      computed,
      key,
    }),
    name,
  );
};

/**
 * Whether a property key names a failure that carries nothing, as `NoSuchElementError`.
 */
const isEmptyFailureKey = ({ computed, key }: Keyed): boolean => {
  return Option.exists(
    staticKeyName({
      computed,
      key,
    }),
    (tag) => {
      return HashSet.has(EMPTY_FAILURE_TAGS, tag);
    },
  );
};

/**
 * Whether a call names a failure that carries nothing by tag, as `Effect.catchTag('NoSuchElementError', …)`.
 */
const catchesEmptyFailure = ({ arguments: passed }: ESTree.CallExpression): boolean => {
  return Array.some(passed, (argument) => {
    const unwrapped = unwrapSyntax(argument);

    return isStringLiteral(unwrapped) && HashSet.has(EMPTY_FAILURE_TAGS, unwrapped.value);
  });
};

/**
 * Whether a node is a call of a constructor of an effect that fails only when a value is missing.
 */
const isMissingValueEffect = (references: References, node: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(unwrapSyntax(node), isNodeOfType('CallExpression')), ({ callee }) => {
    return isReferenceTo(references, callee, MISSING_VALUE_CONSTRUCTORS);
  });
};

/**
 * Whether a pipe step makes an effect that fails only when a value is missing: a call of such a constructor, or the
 * constructor itself passed as the step (`option.pipe(Effect.fromOption, …)`).
 */
const isMissingValueStep = (references: References, node: ESTree.Node): boolean => {
  return isMissingValueEffect(references, node) || isReferenceTo(references, unwrapSyntax(node), MISSING_VALUE_CONSTRUCTORS);
};

/**
 * Whether a handler call maps the failure of such an effect directly: given it as its first argument (data-first), or
 * run as the pipe step right after the effect is made, whether the effect is piped
 * (`Effect.fromOption(option).pipe(…)`) or made by an earlier step (`option.pipe(Effect.fromOption, …)`,
 * `pipe(option, Effect.fromOption, …)`).
 */
const mapsMissingValue = (references: References, call: ESTree.CallExpression): boolean => {
  const dataFirst = Option.exists(Array.head(call.arguments), (argument) => {
    return isMissingValueEffect(references, argument);
  });

  const piped = Option.exists(previousStep(references, call), (step) => {
    return isMissingValueStep(references, step);
  });

  return dataFirst || piped;
};

/**
 * Whether a call of an object-taking function reads its handler from the property: the one of
 * {@link FAILURE_PROPERTIES}, and any of the {@link HANDLER_TABLES}.
 */
const isFailureProperty = (references: References, call: ESTree.CallExpression, property: Keyed): boolean => {
  const named = Array.findFirst(FAILURE_PROPERTIES, ({ callees }) => {
    return isReferenceTo(references, call.callee, callees);
  });

  if (Option.isSome(named)) {
    return isKeyNamed(property, named.value.name);
  }

  return !isEmptyFailureKey(property);
};

/**
 * The handler a property of a handler object holds.
 */
const propertyHandler = (references: References, call: ESTree.CallExpression, property: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(property, isNodeOfType('Property')),
    Option.filter((candidate) => {
      return isFailureProperty(references, call, candidate);
    }),
    Option.map(({ value }) => {
      return value;
    }),
  );
};

/**
 * The arguments of a call that may be failure handlers: all of them, or for an object-taking function the handlers its
 * object arguments hold, with the one that follows a table of them.
 */
const possibleHandlers = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (!isReferenceTo(references, call.callee, HANDLER_OBJECTS)) {
    return call.arguments;
  }

  /**
   * What an argument that is no object is: after a table the handler that follows it, elsewhere none.
   */
  const following = isReferenceTo(references, call.callee, HANDLER_TABLES) ? Array.of<ESTree.Node> : Array.empty<ESTree.Node>;

  return Array.flatMap(call.arguments, (argument): readonly ESTree.Node[] => {
    return Match.value(unwrapSyntax<ESTree.Node>(argument)).pipe(
      Match.discriminator('type')('ObjectExpression', ({ properties }) => {
        return Array.getSomes(
          Array.map(properties, (property) => {
            return propertyHandler(references, call, property);
          }),
        );
      }),
      Match.orElse(following),
    );
  });
};

/**
 * What a handler written out returns without having seen the failure: the returns of a function that reads no
 * parameter, and the value of `Function.constant(value)`; nothing for any other expression.
 */
const blindReturns = (references: References, handler: ESTree.Node): readonly ESTree.Node[] => {
  if (handler.type === 'CallExpression' && isReferenceTo(references, handler.callee, ['Function.constant'])) {
    return handler.arguments;
  }

  if (!isFunctionLike(handler) || !readsNoParameter(references.sourceCode, handler)) {
    return [];
  }

  return returnedExpressions(references.sourceCode, handler);
};

/**
 * The failures a returned expression may carry: the argument of `Effect.fail(…)`, what the function of
 * `Effect.failSync(…)` returns, or the expression itself.
 */
const failuresOf = (references: References, returned: ESTree.Node): readonly ESTree.Node[] => {
  const unwrapped = unwrapSyntax(returned);

  if (unwrapped.type !== 'CallExpression') {
    return [unwrapped];
  }

  const passed = Array.take(unwrapped.arguments, 1);

  if (isReferenceTo(references, unwrapped.callee, ['Effect.failSync'])) {
    return Array.flatMap(passed, (build) => {
      return returnedExpressions(references.sourceCode, writtenValue(references.sourceCode, build));
    });
  }

  if (!isReferenceTo(references, unwrapped.callee, ['Effect.fail'])) {
    return [unwrapped];
  }

  return Array.map(passed, unwrapSyntax<ESTree.Node>);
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
 * Whether a returned expression is a new failure written in place: `Failure.make({ … })`, `new Failure({ … })`, or
 * `Effect.fail(…)` or `Effect.failSync(…)` of either.
 */
const isNewFailure = (references: References, returned: ESTree.Node): boolean => {
  const failures = failuresOf(references, returned);

  return Array.isReadonlyArrayNonEmpty(failures) && Array.every(failures, isConstructionFromObject);
};

/**
 * Whether an expression calls a helper of the file that only ever returns a new failure: a function each of whose
 * returned expressions is one, as `const notFound = (root) => NotFound.make({ … })`. Only one call is followed.
 */
const isFailureOfHelper = (references: References, returned: ESTree.Node): boolean => {
  return pipe(
    Array.head(failuresOf(references, returned)),
    Option.filter(isNodeOfType('CallExpression')),
    Option.flatMap((call) => {
      return calledDefinition(references.sourceCode, call);
    }),
    Option.map((definition) => {
      return returnedExpressions(references.sourceCode, definition);
    }),
    Option.filter(Array.isReadonlyArrayNonEmpty),
    Option.exists(
      Array.every((expression) => {
        return isNewFailure(references, expression);
      }),
    ),
  );
};

/**
 * Whether a handler, written out or named in the file, returns a new failure without having seen the one it handles;
 * the new one is written in place or built by a helper of the file.
 */
const discardsFailure = (references: References, handler: ESTree.Node): boolean => {
  return Array.some(blindReturns(references, writtenValue(references.sourceCode, handler)), (returned) => {
    return isNewFailure(references, returned) || isFailureOfHelper(references, returned);
  });
};

/**
 * Rejects a failure handler of `Effect.mapError`, `Effect.mapErrorEager`, `Stream.mapError`, `Effect.mapBoth`
 * (`onFailure`), `Effect.try`, `Effect.tryPromise` and `Result.try` (`catch`), `Stream.fromReadableStream` (`onError`),
 * `Stream.fromAsyncIterable` (its second argument), `Effect.matchEffect` and `matchCauseEffect` (`onFailure`), and
 * `Effect.catch`, `catchEager`, `catchIf`, `catchFilter`, `catchCause`, `catchTag`, `catchTags`, `catchReason` and
 * `catchReasons` that reads no parameter and returns a failure built with `X.make({ … })` or `new X({ … })` (directly,
 * or as `Effect.fail(…)` or `Effect.failSync(…)`), or by a function of the file that returns nothing else
 * (`() => notFound(root)`): the failure it handles is thrown away, so the new one cannot name it as its `cause`. A
 * handler may be named (`Effect.mapError(refusal)`, a function of the file) or a constant
 * (`Function.constant(X.make({ … }))`).
 *
 * Only the handler's own returned expressions are looked at. Left alone on purpose: a failure built in a nested or an
 * imported function, held by a name (`() => failure`), written as a cause (`Effect.failCause(…)`) or yielded by a
 * generator, and the handlers of failures that carry nothing (those of the tags `NoSuchElementError` and
 * `TimeoutError`, and a handler mapping the failure of an effect built directly with `Effect.fromNullishOr` or
 * `fromOption`, called or passed as the pipe step before it).
 *
 * It also rejects an `onFailure` of a `Result.match` over a `Result.try` that reads no parameter, whatever it returns
 * ({@link droppedThrow}): `Result.try` catches everything the call throws, a bug's throw too, and the match drops it
 * unseen.
 */
export const noDiscardedFailureCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const dropped = droppedThrow(references, node);

        if (Option.isSome(dropped)) {
          context.report({
            messageId: 'droppedThrow',
            node: dropped.value,
          });
        }

        const isHandlerCall = isReferenceTo(references, node.callee, [...FAILURE_HANDLERS, ...HANDLER_OBJECTS]);

        if (!isHandlerCall || catchesEmptyFailure(node) || mapsMissingValue(references, node)) {
          return;
        }

        Array.forEach(possibleHandlers(references, node), (handler) => {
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
      description: 'Disallow a failure handler that builds a new failure without reading the one it handles, which discards the failure it handles instead of naming it, as `cause` or in the message.',
    },
    messages: {
      discardedCause: 'This failure handler does not read the failure it maps, which is discarded. Take the failure as a parameter and name it in the new failure, as its `cause` or in its message.',
      droppedThrow:
        'This handler does not read what it is given, so whatever `Result.try` caught is dropped, a bug’s throw included. Take the thrown value as a parameter and act on it: name it in what the handler returns, or answer only the error it expects. Where every throw means that there is no value, `Option.liftThrowable` says so.',
    },
    type: 'problem',
  },
});
