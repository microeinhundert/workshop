import { Array, Function, HashSet, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from './child-nodes.ts';
import { bodyIndex } from './effect-fn-body.ts';
import { isFileSystemCall } from './file-system-calls.ts';
import { localDefinition } from './local-function.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { recoversWholeFailure } from './swallowing-steps.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The function constructors whose generator body takes the steps passed after it: `Effect.fn('name')(function* …, steps)`
 * is read through its inner call, `Effect.fn(function* …, steps)` and `Effect.fnUntraced(function* …, steps)` directly.
 */
const FN_CONSTRUCTORS = ['Effect.fn', 'Effect.fnUntraced'];

/**
 * How many helpers deep a file system call is followed: a call of a helper that calls a helper that calls the file system
 * is three deep.
 */
const MAX_DEPTH = 3;

/**
 * Whether a call builds an effect function: `Effect.fn('name')(…)`, `Effect.fn(…)` or `Effect.fnUntraced(…)`.
 */
export const buildsEffectFn = (references: References, call: ESTree.CallExpression): boolean => {
  const { callee } = call;

  return Match.value(callee).pipe(
    Match.discriminator('type')('CallExpression', (inner) => {
      return isReferenceTo(references, inner.callee, ['Effect.fn']);
    }),
    Match.orElse((direct) => {
      return isReferenceTo(references, direct, FN_CONSTRUCTORS);
    }),
  );
};

/**
 * The code a call of a module-local name runs: the function the name holds, or the generator body of an `Effect.fn` it
 * holds.
 */
const helperBody = (references: References, callee: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    localDefinition(references, callee),
    Option.flatMap((definition): Option.Option<ESTree.Node> => {
      if (isRuntimeFunction(definition)) {
        return Option.some(definition);
      }

      if (definition.type !== 'CallExpression' || !buildsEffectFn(references, definition)) {
        return Option.none();
      }

      return Array.get(definition.arguments, bodyIndex(definition));
    }),
    Option.filter(isRuntimeFunction),
  );
};

/**
 * The effect a returned expression stands for: the one a `yield*` delegates to, or the expression itself.
 */
const delegated = (expression: ESTree.Node): ESTree.Node => {
  const returned = unwrapSyntax(expression);

  if (returned.type !== 'YieldExpression') {
    return returned;
  }

  return Option.getOrElse(Option.fromNullishOr(returned.argument), Function.constant(returned));
};

/**
 * Whether a helper recovers the whole failure of what it returns on every path (`read.pipe(Effect.tapError(log),
 * Effect.orElseSucceed(() => value))`), so a swallow by its caller drops nothing.
 */
const recoversInside = (references: References, helper: ESTree.Node): boolean => {
  const returned = returnedExpressions(references.sourceCode, helper);

  return (
    !Array.isReadonlyArrayEmpty(returned) &&
    Array.every(returned, (expression) => {
      return recoversWholeFailure(references, delegated(expression));
    })
  );
};

/**
 * How a node is read for a reach of the file system.
 */
interface Reach {
  /**
   * Whether to look below the node too, outside any function nested in it.
   */
  readonly deep: boolean;
  /**
   * The start offsets of the helpers being followed (an offset, not the node: an Effect set compares by structure, and a
   * node hashed by structure walks the tree through its `parent` links), so that helpers that call each other end.
   */
  readonly reading: HashSet.HashSet<number>;
}

/**
 * Whether a node is a call of a method of the file system, or of a helper of the module whose body reaches it; for a deep
 * reach, also whether anything below the node does.
 */
const reachesFileSystemFrom = (references: References, node: ESTree.Node, reach: Reach): boolean => {
  if (isFileSystemCall(references, node)) {
    return true;
  }

  const helper = pipe(
    Option.liftPredicate(unwrapSyntax(node), isNodeOfType('CallExpression')),
    Option.filter(() => {
      return HashSet.size(reach.reading) < MAX_DEPTH;
    }),
    Option.flatMap((call) => {
      return helperBody(references, call.callee);
    }),
    Option.filter((body) => {
      return !HashSet.has(reach.reading, body.start) && !recoversInside(references, body);
    }),
  );

  const followed = Option.exists(helper, (body) => {
    return reachesFileSystemFrom(references, body, {
      deep: true,
      reading: HashSet.add(reach.reading, body.start),
    });
  });

  if (followed || !reach.deep) {
    return followed;
  }

  return Array.some(childNodes(node, references.sourceCode.visitorKeys), (child) => {
    return !isRuntimeFunction(child) && reachesFileSystemFrom(references, child, reach);
  });
};

/**
 * Whether a node is a call of a method of the file system service, or of a function of the module that reaches one at
 * most three calls deep, whatever reasons it recovers inside: a helper that recovers `NotFound` still lets every other
 * reason through. A helper that recovers the whole `PlatformError` on every path it returns (`Effect.orElseSucceed`,
 * `Effect.ignore`, a `catchTag` of `'PlatformError'`, after a logging `tapError` or not) leaves nothing to swallow and
 * is not one. A function nested in the helper (a callback, a thunk) is not followed.
 */
export const isFileSystemEffect = (references: References, node: ESTree.Node): boolean => {
  return reachesFileSystemFrom(references, node, {
    deep: false,
    reading: HashSet.empty(),
  });
};

/**
 * Whether a node holds a call that reaches the file system, as {@link isFileSystemEffect} reads a call, outside any
 * function nested in it.
 */
export const callsFileSystem = (references: References, node: ESTree.Node): boolean => {
  return reachesFileSystemFrom(references, node, {
    deep: true,
    reading: HashSet.empty(),
  });
};
