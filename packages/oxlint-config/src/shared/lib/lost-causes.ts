import { Array, Function, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from './called-definition.ts';
import { isConstruction, isShownNoFailure } from './failure-constructions.ts';
import { isFunctionLike } from './local-definitions.ts';
import { isNodeOfType } from './node-types.ts';
import { constructedObject } from './object-constructions.ts';
import { propertyValue } from './property-value.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { readsNoParameter } from './unread-parameters.ts';

/**
 * The functions whose `catch` builds the failure of what foreign code threw or rejected with.
 */
const TRIES = ['Effect.try', 'Effect.tryPromise', 'Result.try'];

/**
 * The functions of the file a handler stands for: the one it is or names, or those that the function it is made by
 * returns (`catch: endedWith('reading')`). One that reads no parameter is left out: it drops what it is given whole.
 */
const handlerFunctions = ({ sourceCode }: References, handler: ESTree.Node): readonly ESTree.Node[] => {
  const written = writtenValue(sourceCode, handler);

  const functions = pipe(
    Option.liftPredicate(written, isNodeOfType('CallExpression')),
    Option.flatMap((call) => {
      return calledDefinition(sourceCode, call);
    }),
    Option.match({
      onNone: () => {
        return Array.of(written);
      },
      onSome: (maker) => {
        return Array.map(returnedExpressions(sourceCode, maker), unwrapSyntax<ESTree.Node>);
      },
    }),
  );

  return Array.filter(functions, (candidate) => {
    return isFunctionLike(candidate) && !readsNoParameter(sourceCode, candidate);
  });
};

/**
 * What a returned expression gives as the failure: the argument of `Cause.fail(…)`, or the expression itself.
 */
const givenFailure = (references: References, returned: ESTree.Node): ESTree.Node => {
  const written = unwrapSyntax(returned);

  if (written.type !== 'CallExpression' || !isReferenceTo(references, written.callee, ['Cause.fail'])) {
    return written;
  }

  return Option.match(Array.head<ESTree.Node>(written.arguments), {
    onNone: Function.constant<ESTree.Node>(written),
    onSome: unwrapSyntax<ESTree.Node>,
  });
};

/**
 * Whether an object literal gives a `cause`, itself or, for all the file shows, by what it spreads.
 */
const givesCause = (object: ESTree.ObjectExpression): boolean => {
  return Option.isSome(propertyValue(object, 'cause')) || Array.some(object.properties, isNodeOfType('SpreadElement'));
};

/**
 * Whether a returned expression builds a failure from an object without a `cause`.
 */
const isWithoutCause = (references: References, returned: ESTree.Node): boolean => {
  const failure = givenFailure(references, returned);

  if (!isConstruction(failure) || isShownNoFailure(references, failure)) {
    return false;
  }

  return Option.exists(constructedObject(failure), (object) => {
    return !givesCause(object);
  });
};

/**
 * Whether a returned expression calls a function of the file that builds such a failure. Only one call is followed.
 */
const isWithoutCauseByHelper = (references: References, returned: ESTree.Node): boolean => {
  const { sourceCode } = references;

  return pipe(
    Option.liftPredicate(givenFailure(references, returned), isNodeOfType('CallExpression')),
    Option.flatMap((call) => {
      return calledDefinition(sourceCode, call);
    }),
    Option.exists((helper) => {
      return Array.some(returnedExpressions(sourceCode, helper), (expression) => {
        return isWithoutCause(references, expression);
      });
    }),
  );
};

/**
 * Whether a node stands inside another.
 */
const isInside = (outer: ESTree.Node, node: ESTree.Node): boolean => {
  return node.range[0] >= outer.range[0] && node.range[1] <= outer.range[1];
};

/**
 * What the `catch` option of a call holds.
 */
const catchOf = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return pipe(
    Array.head(call.arguments),
    Option.map(unwrapSyntax<ESTree.Node>),
    Option.filter(isNodeOfType('ObjectExpression')),
    Option.flatMap((options) => {
      return propertyValue(options, 'catch');
    }),
  );
};

/**
 * The expressions a handler returns that build a failure without a `cause`, themselves or by a function of the file.
 */
const losingReturns = (references: References, handler: ESTree.Node): readonly ESTree.Node[] => {
  return pipe(
    handlerFunctions(references, handler),
    Array.flatMap((fn) => {
      return returnedExpressions(references.sourceCode, fn);
    }),
    Array.filter((returned) => {
      return isWithoutCause(references, returned) || isWithoutCauseByHelper(references, returned);
    }),
  );
};

/**
 * Where the `catch` of a call of one of the {@link TRIES} builds a failure that tells what was thrown and does not hold
 * it: each returned expression that builds one, itself or by a function of the file, or the handler where that is
 * declared apart.
 */
export const lostCauses = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (!isReferenceTo(references, call.callee, TRIES)) {
    return [];
  }

  return Array.flatMap(Option.toArray(catchOf(call)), (handler) => {
    const losing = losingReturns(references, handler);

    const isApart = Array.some(losing, (returned) => {
      return !isInside(handler, returned);
    });

    if (isApart) {
      return Array.of(handler);
    }

    return losing;
  });
};
