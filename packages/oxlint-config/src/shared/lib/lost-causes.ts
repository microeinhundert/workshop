import { Array, Function, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from './called-definition.ts';
import { isConstruction, isShownNoFailure } from './failure-constructions.ts';
import { alternativesOf } from './held-values.ts';
import { isFunctionLike } from './local-definitions.ts';
import { isNodeOfType } from './node-types.ts';
import { constructedObject } from './object-constructions.ts';
import { propertyValue } from './property-value.ts';
import { isReferenceStartingWith, isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { staticKeyName } from './static-name.ts';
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
 * What a returned expression gives as the failure, one for each branch of a conditional or side of a `??`: the argument
 * of `Cause.fail(…)`, or the expression itself.
 */
const givenFailures = (references: References, returned: ESTree.Node): readonly ESTree.Node[] => {
  return Array.flatMap(alternativesOf(returned), (written) => {
    if (written.type !== 'CallExpression' || !isReferenceTo(references, written.callee, ['Cause.fail'])) {
      return [written];
    }

    return Array.flatMap(written.arguments, alternativesOf);
  });
};

/**
 * Whether an object literal gives a `cause`: itself, by a value that is built with one on each of its branches, as the
 * reason of a failure (`Refused.make({ reason: Unread.make({ cause }) })`), or, for all the file shows, by what it
 * spreads.
 */
const givesCause = (references: References, object: ESTree.ObjectExpression): boolean => {
  return Array.some(object.properties, (property) => {
    if (property.type === 'SpreadElement' || Option.contains(staticKeyName(property), 'cause')) {
      return true;
    }

    return Array.every(alternativesOf(property.value), (built) => {
      return Option.exists(constructedObject(references, built), (held) => {
        return givesCause(references, held);
      });
    });
  });
};

/**
 * Whether a failure is built from an object that gives no `cause`.
 */
const isWithoutCause = (references: References, failure: ESTree.Node): boolean => {
  if (!isConstruction(failure) || isShownNoFailure(references, failure)) {
    return false;
  }

  return Option.exists(constructedObject(references, failure), (object) => {
    return !givesCause(references, object);
  });
};

/**
 * What a function of the file that a call calls builds without a `cause`. Only one call is followed.
 */
const builtByHelper = (references: References, failure: ESTree.Node): readonly ESTree.Node[] => {
  const { sourceCode } = references;

  return pipe(
    Option.liftPredicate(failure, isNodeOfType('CallExpression')),
    Option.flatMap((call) => {
      return calledDefinition(sourceCode, call);
    }),
    Option.toArray,
    Array.flatMap((helper) => {
      return returnedExpressions(sourceCode, helper);
    }),
    Array.flatMap((returned) => {
      return givenFailures(references, returned);
    }),
    Array.filter((given) => {
      return isWithoutCause(references, given);
    }),
  );
};

/**
 * Whether a call or a `new` builds a failure of Effect's own platform (`PlatformError.systemError(…)`), whose `cause`
 * is an option of its constructor and no field a file declares.
 */
const isOfPlatform = (references: References, built: ESTree.Node): boolean => {
  return isConstruction(built) && isReferenceStartingWith(references, built.callee, 'PlatformError.');
};

/**
 * Where a failure does not hold what was thrown, and whether each one built there is of Effect's own platform.
 */
interface LostCause {
  readonly isPlatform: boolean;
  readonly node: ESTree.Node;
}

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
 * The failures a handler gives that are built without a `cause`, themselves or by a function of the file.
 */
const losingFailures = (references: References, handler: ESTree.Node): readonly LostCause[] => {
  return pipe(
    handlerFunctions(references, handler),
    Array.flatMap((fn) => {
      return returnedExpressions(references.sourceCode, fn);
    }),
    Array.flatMap((returned) => {
      return givenFailures(references, returned);
    }),
    Array.flatMap((node) => {
      const built = isWithoutCause(references, node) ? [node] : builtByHelper(references, node);

      const lost: LostCause = {
        isPlatform: Array.every(built, (failure) => {
          return isOfPlatform(references, failure);
        }),
        node,
      };

      return Array.map(Array.take(built, 1), Function.constant(lost));
    }),
  );
};

/**
 * Where the `catch` of a call of one of the {@link TRIES} builds a failure that does not hold what was thrown: each
 * such failure, built there or by a function of the file, or the handler where that is declared apart.
 */
export const lostCauses = (references: References, call: ESTree.CallExpression): readonly LostCause[] => {
  if (!isReferenceTo(references, call.callee, TRIES)) {
    return [];
  }

  return Array.flatMap(Option.toArray(catchOf(call)), (handler) => {
    const losing = losingFailures(references, handler);

    const isApart = Array.some(losing, ({ node }) => {
      return !isInside(handler, node);
    });

    if (isApart) {
      return [
        {
          isPlatform: Array.every(losing, ({ isPlatform }) => {
            return isPlatform;
          }),
          node: handler,
        },
      ];
    }

    return losing;
  });
};
