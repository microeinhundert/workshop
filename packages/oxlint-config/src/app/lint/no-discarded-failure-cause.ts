import { Array, Match, Option, pipe, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, madeValues, writtenValue } from '../../shared/lib/called-definition.ts';
import { BROAD_EFFECT_CATCH_METHODS } from '../../shared/lib/effect/broad-catch-handlers.ts';
import { droppedThrow } from '../../shared/lib/effect/dropped-throws.ts';
import { catchesEmptyFailure, isEmptyFailureKey, mapsMissingValue } from '../../shared/lib/effect/empty-failures.ts';
import { isConstruction, isShownNoFailure } from '../../shared/lib/effect/failure-constructions.ts';
import { alternativesOf } from '../../shared/lib/effect/held-values.ts';
import { lostCauses } from '../../shared/lib/effect/lost-causes.ts';
import { constructedObject } from '../../shared/lib/effect/object-constructions.ts';
import { isFunctionLike, isNodeOfType, listsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpressions } from '../../shared/lib/returned-expressions.ts';
import { type Keyed, staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { readsNoParameter } from '../../shared/lib/unread-parameters.ts';

/**
 * The functions whose callback receives the failure and returns the new failure (`mapError`,
 * and the `onError` argument of `Stream.fromAsyncIterable`) or an effect that fails with it
 * (`catch`, `catchIf`, `catchFilter`, `catchCause`, `catchTag`, `catchReason`).
 */
const FAILURE_HANDLERS = [...BROAD_EFFECT_CATCH_METHODS, 'Effect.catchCause', 'Effect.catchReason', 'Effect.catchTag', 'Effect.mapError', 'Effect.mapErrorEager', 'Stream.fromAsyncIterable', 'Stream.mapError'];

/**
 * The functions that take a handler per tag or reason, and after them one for the failures those leave.
 */
const HANDLER_TABLES = ['Effect.catchReasons', 'Effect.catchTags'];

/**
 * The functions that take an object of handlers: the {@link HANDLER_TABLES}, and those of {@link FAILURE_PROPERTIES}.
 */
const HANDLER_OBJECTS = [...HANDLER_TABLES, 'Effect.mapBoth', 'Effect.matchCauseEffect', 'Effect.matchEffect', 'Effect.try', 'Effect.tryPromise', 'Result.try', 'Stream.fromReadableStream'];

/**
 * The functions whose handler returns an effect, not the new failure itself.
 */
const EFFECT_HANDLERS = [...BROAD_EFFECT_CATCH_METHODS, ...HANDLER_TABLES, 'Effect.catchCause', 'Effect.catchReason', 'Effect.catchTag', 'Effect.matchCauseEffect', 'Effect.matchEffect'];

/**
 * A call that takes a failure handler, with the references of its file.
 */
interface HandlerCall {
  readonly call: ESTree.CallExpression;
  readonly references: References;
}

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

  return Array.flatMap(passed, alternativesOf);
};

/**
 * Whether what a handler returns itself, not given to `Effect.fail`, is an effect that is no failure, as
 * `PubSub.make({ … })`: the handler returns an effect, and a failure is one that fails, but not every value built from
 * an object is a failure. What is given to `Effect.fail` is the failure whatever it is built with.
 */
const isOtherEffect = ({ call, references }: HandlerCall, returned: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax<ESTree.Node>(returned);
  const isGivenToFail = !listsNode(failuresOf(references, returned), unwrapped);

  if (isGivenToFail || !isReferenceTo(references, call.callee, EFFECT_HANDLERS)) {
    return false;
  }

  return isConstruction(unwrapped) && isShownNoFailure(references, unwrapped);
};

/**
 * Whether a returned expression is a new failure written in place: `Failure.make({ … })`, `new Failure({ … })`,
 * `PlatformError.systemError({ … })`, or `Effect.fail(…)` or `Effect.failSync(…)` of one.
 */
const isNewFailure = (handling: HandlerCall, returned: ESTree.Node): boolean => {
  const failures = failuresOf(handling.references, returned);

  if (Array.isReadonlyArrayEmpty(failures) || isOtherEffect(handling, returned)) {
    return false;
  }

  return Array.every(failures, (failure) => {
    return Option.isSome(constructedObject(handling.references, failure));
  });
};

/**
 * Whether an expression calls a helper of the file that only ever returns a new failure: a function each of whose
 * returned expressions is one, as `const notFound = (root) => NotFound.make({ … })`. Only one call is followed.
 */
const isFailureOfHelper = (handling: HandlerCall, returned: ESTree.Node): boolean => {
  const { references } = handling;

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
        return isNewFailure(handling, expression);
      }),
    ),
  );
};

/**
 * The handlers a handler stands for: the one it is or names, or those a function of the file makes where it is a call
 * of one (`unread('manifest')`), one for each branch of a conditional and each a name may stand for.
 */
const standingHandlers = ({ sourceCode }: References, handler: ESTree.Node): readonly ESTree.Node[] => {
  return Array.map(Array.flatMap(madeValues(sourceCode, handler), alternativesOf), (made) => {
    return writtenValue(sourceCode, made);
  });
};

/**
 * Whether a handler, written out, named in the file or made by a function of it,
 * returns a new failure without having seen the one it handles, on one of its branches
 * at least; the new one is written in place or built by a helper of the file.
 */
const discardsFailure = (handling: HandlerCall, handler: ESTree.Node): boolean => {
  const { references } = handling;

  const returns = pipe(
    standingHandlers(references, handler),
    Array.flatMap((standing) => {
      return blindReturns(references, standing);
    }),
    Array.flatMap(alternativesOf),
  );

  return Array.some(returns, (returned) => {
    return isNewFailure(handling, returned) || isFailureOfHelper(handling, returned);
  });
};

/**
 * The handlers of a call that build a new failure without having seen the one they handle ({@link discardsFailure}).
 */
const discardingHandlers = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  const isHandlerCall = isReferenceTo(references, call.callee, [...FAILURE_HANDLERS, ...HANDLER_OBJECTS]);

  if (!isHandlerCall || catchesEmptyFailure(call) || mapsMissingValue(references, call)) {
    return [];
  }

  const handling: HandlerCall = {
    call,
    references,
  };

  return Array.filter(possibleHandlers(references, call), (handler) => {
    return discardsFailure(handling, handler);
  });
};

/**
 * Rejects a failure handler of `Effect.mapError`, `Effect.mapErrorEager`, `Stream.mapError`, `Effect.mapBoth`
 * (`onFailure`), `Effect.try`, `Effect.tryPromise` and `Result.try` (`catch`), `Stream.fromReadableStream`
 * (`onError`), `Stream.fromAsyncIterable` (its second argument), `Effect.matchEffect` and `matchCauseEffect`
 * (`onFailure`), and `Effect.catch`, `catchEager`, `catchIf`, `catchFilter`, `catchCause`, `catchTag`,
 * `catchTags`, `catchReason` and `catchReasons` that reads no parameter and returns a failure built with
 * `X.make({ … })` or `new X({ … })` (directly, or as `Effect.fail(…)` or `Effect.failSync(…)`), or by a
 * function of the file that returns nothing else (`() => notFound(root)`): the failure it handles is thrown
 * away, so the new one cannot name it as its `cause`. A handler may be named (`Effect.mapError(refusal)`, a
 * function of the file), a constant (`Function.constant(X.make({ … }))`) or made by a function of the file
 * (`Effect.mapError(unread('manifest'))`, where `unread` returns such a handler).
 *
 * Only the handler's own returned expressions are looked at. Left alone on purpose: a handler made by an
 * imported function or by a second function of the file, a failure built in a nested or an imported function,
 * held by a name (`() => failure`), written as a cause (`Effect.failCause(…)`) or yielded by a generator, an
 * effect that the file shows to be no failure where the handler returns it itself, not given to `Effect.fail`
 * (`PubSub.make({ … })`), and the handlers of failures that carry nothing (those of the tags
 * `NoSuchElementError` and `TimeoutError`, one or a list of them, and a handler mapping the failure of an effect
 * built directly with `Effect.fromNullishOr` or `fromOption`, called or passed as the pipe step before it).
 *
 * It also rejects an `onFailure` of a `Result.match` over a `Result.try` that reads
 * no parameter, whatever it returns ({@link droppedThrow}): `Result.try` catches
 * everything the call throws, a bug's throw too, and the match drops it unseen.
 *
 * And it rejects a `catch` of `Effect.try`, `Effect.tryPromise` or `Result.try` that reads what
 * was thrown and builds a failure without a `cause`, itself or in the reason it names
 * ({@link lostCauses}): its message may tell the value, but the stack and the cause it wraps are
 * gone. The failure of a typed error, whose fields say what a caller needs, is not asked for one.
 */
export const noDiscardedFailureCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const findings = {
          discardedCause: discardingHandlers(references, node),
          droppedThrow: Option.toArray(droppedThrow(references, node)),
        };

        Array.forEach(Record.toEntries(findings), ([messageId, nodes]) => {
          Array.forEach(nodes, (found) => {
            context.report({
              messageId,
              node: found,
            });
          });
        });

        Array.forEach(lostCauses(references, node), (lost) => {
          context.report({
            messageId: lost.isPlatform ? 'lostPlatformCause' : 'lostCause',
            node: lost.node,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        'Disallow a failure handler that builds a new failure without reading the one it handles, which discards the failure it handles instead of naming it, as `cause` or in the message, and a `catch` whose failure does not hold what was thrown as its `cause`.',
    },
    messages: {
      discardedCause: 'This failure handler does not read the failure it maps, which is discarded. Take the failure as a parameter and name it in the new failure, as its `cause` or in its message.',
      droppedThrow:
        'This handler does not read what it is given, so whatever `Result.try` caught is dropped, a bug’s throw included. Take the thrown value as a parameter and act on it: name it in what the handler returns, or answer only the error it expects. Where every throw means that there is no value, `Option.liftThrowable` says so.',
      lostCause:
        'This failure does not hold what was thrown, so its stack and the cause it wraps are lost. Give the failure the thrown value as its `cause`, declared with `ServerOnlyCause` of `@microeinhundert/effect-kit`, which never encodes it. Where there is nothing to keep, as in a failure that is one of the outcomes the caller expects or whose message says it all, say so in the comment that disables this rule here.',
      lostPlatformCause:
        'This failure does not hold what was thrown, so its stack and the cause it wraps are lost. Pass the thrown value as the `cause` the constructor of a `PlatformError` takes. Where there is nothing to keep, as in a failure that is one of the outcomes the caller expects or whose message says it all, say so in the comment that disables this rule here.',
    },
    type: 'problem',
  },
});
