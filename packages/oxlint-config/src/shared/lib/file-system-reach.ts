import { Array, Function, HashSet, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from './child-nodes.ts';
import { bodyIndex } from './effect-fn-body.ts';
import { isFileSystemCall } from './file-system-calls.ts';
import { localDefinition } from './local-function.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { recoversWholeFailure } from './whole-recovery.ts';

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
 * What the reading of a helper's body for a recovery of its returns needs: the references, the helpers being followed
 * (itself included) and the reach of {@link reachesFileSystemFrom}, passed in because the two read each other.
 */
interface Recovery {
  readonly reachesFrom: (references: References, node: ESTree.Node, reach: Reach) => boolean;
  readonly reading: HashSet.HashSet<number>;
  readonly references: References;
}

/**
 * Whether a node itself is a call of the file system, or of a helper that reaches it.
 */
const reachesItself = (recovery: Recovery, node: ESTree.Node): boolean => {
  return recovery.reachesFrom(recovery.references, node, {
    deep: false,
    reading: recovery.reading,
  });
};

/**
 * Whether anything in a node, nested functions included, calls the file system or a helper that reaches it.
 */
const holdsReach = (recovery: Recovery, node: ESTree.Node): boolean => {
  if (reachesItself(recovery, node)) {
    return true;
  }

  return Array.some(childNodes(node, recovery.references.sourceCode.visitorKeys), (child) => {
    return holdsReach(recovery, child);
  });
};

/**
 * Whether a node holds a call that reaches the file system outside the `return` statements below it and outside nested
 * functions: what no recovery of the returns covers (`yield* fs.remove(path); return yield* read.pipe(Effect.ignore)`).
 */
const reachesBesideReturns = (recovery: Recovery, node: ESTree.Node): boolean => {
  if (node.type !== 'ReturnStatement') {
    return (
      reachesItself(recovery, node) ||
      Array.some(childNodes(node, recovery.references.sourceCode.visitorKeys), (child) => {
        return !isRuntimeFunction(child) && reachesBesideReturns(recovery, child);
      })
    );
  }

  return false;
};

/**
 * Whether a generator body is the body of an `Effect.fn` or `Effect.fnUntraced` call that takes steps after it, which act
 * like the steps of a `pipe` and may reach the file system or fail again: such a helper is followed, not judged by its
 * returns alone.
 */
const hasStepsAfterBody = (references: References, helper: ESTree.Node): boolean => {
  const { parent } = helper;

  if (parent?.type !== 'CallExpression' || !buildsEffectFn(references, parent)) {
    return false;
  }

  return parent.arguments.length > bodyIndex(parent) + 1;
};

/**
 * Whether a helper recovers the whole failure of what it returns on every path (`read.pipe(Effect.tapError(log),
 * Effect.orElseSucceed(() => value))`), so a swallow by its caller drops nothing: every returned expression recovers it
 * whole with nothing in or after the recovery that reaches the file system, and the body holds no file system reach
 * outside its returns.
 */
const recoversInside = (recovery: Recovery, helper: ESTree.Node): boolean => {
  const returned = returnedExpressions(recovery.references.sourceCode, helper);

  if (Array.isReadonlyArrayEmpty(returned) || !isRuntimeFunction(helper)) {
    return false;
  }

  if (hasStepsAfterBody(recovery.references, helper)) {
    return false;
  }

  if (helper.body?.type === 'BlockStatement' && reachesBesideReturns(recovery, helper.body)) {
    return false;
  }

  return Array.every(returned, (expression) => {
    return recoversWholeFailure(recovery.references, delegated(expression), (step) => {
      return holdsReach(recovery, step);
    });
  });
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
 * The helper a call of a node runs and a file system reach inside it is judged on: a module-local function not being read
 * yet, within the depth limit, that does not recover the whole failure of its returns.
 */
const helperToFollow = (recovery: Recovery, node: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(unwrapSyntax(node), isNodeOfType('CallExpression')),
    Option.filter(() => {
      return HashSet.size(recovery.reading) < MAX_DEPTH;
    }),
    Option.flatMap((call) => {
      return helperBody(recovery.references, call.callee);
    }),
    Option.filter((body) => {
      return (
        !HashSet.has(recovery.reading, body.start) &&
        !recoversInside(
          {
            ...recovery,
            reading: HashSet.add(recovery.reading, body.start),
          },
          body,
        )
      );
    }),
  );
};

/**
 * The effect a `yield*` delegates to by its name, when the name is a module-level `const` holding one that is not being read
 * yet and within the depth limit: `const removal = fileSystem.remove(lock)` then `yield* removal`. A name that holds a function
 * is no effect and is not read.
 */
const effectHeldByName = (reach: Reach, references: References, node: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('YieldExpression')),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
    Option.filter(() => {
      return HashSet.size(reach.reading) < MAX_DEPTH;
    }),
    Option.flatMap((argument) => {
      return localDefinition(references, argument);
    }),
    Option.filter((definition) => {
      return !isRuntimeFunction(definition) && !HashSet.has(reach.reading, definition.start);
    }),
  );
};

/**
 * Where a read of the file system goes on from a node: the effect a `yield*` names, or the body of a helper the node calls,
 * with the reach it is read by.
 */
interface Followed {
  readonly node: ESTree.Node;
  readonly reach: Reach;
}

/**
 * What a node names or calls that is read for a reach of the file system next; none when it names nothing of the module.
 */
const followedFrom = (recovery: Recovery, node: ESTree.Node, reach: Reach): Option.Option<Followed> => {
  const held = effectHeldByName(reach, recovery.references, node);

  if (Option.isSome(held)) {
    return Option.some({
      node: held.value,
      reach: {
        ...reach,
        reading: HashSet.add(reach.reading, held.value.start),
      },
    });
  }

  return Option.map(helperToFollow(recovery, node), (body) => {
    return {
      node: body,
      reach: {
        deep: true,
        reading: HashSet.add(reach.reading, body.start),
      },
    };
  });
};

/**
 * Whether a node is a call of a method of the file system, or of a helper of the module whose body reaches it; for a deep
 * reach, also whether anything below the node does.
 */
const reachesFileSystemFrom = (references: References, node: ESTree.Node, reach: Reach): boolean => {
  if (isFileSystemCall(references, node)) {
    return true;
  }

  const followed = Option.exists(
    followedFrom(
      {
        reachesFrom: reachesFileSystemFrom,
        reading: reach.reading,
        references,
      },
      node,
      reach,
    ),
    (next) => {
      return reachesFileSystemFrom(references, next.node, next.reach);
    },
  );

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
 * `ignore`, `ignoreCause`, `option`, a blind `match`, a `catch`, `catchTag`/`catchTags` of `'PlatformError'` or with a fallback whose
 * handler is proven never to fail, a `catchReason`/`catchReasons` of `'PlatformError'` whose fallback and reason handlers never fail, after a logging `tapError` or not), with
 * no file system reach in a handler or a step after it and none in its body outside its returns, leaves nothing to swallow
 * and is not one; an `Effect.fn` with steps after its body is always followed. A function nested in the helper (a callback, a thunk) is not followed.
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
