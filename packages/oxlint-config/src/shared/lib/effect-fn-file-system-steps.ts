import { Array, Boolean, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { bodyIndex } from './effect-fn-body.ts';
import { isFileSystemCall } from './file-system-calls.ts';
import { isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';

/**
 * The function constructors whose generator body takes the steps passed after it: `Effect.fn('name')(function* …, steps)`
 * is read through its inner call, `Effect.fn(function* …, steps)` and `Effect.fnUntraced(function* …, steps)` directly.
 */
const FN_CONSTRUCTORS = ['Effect.fn', 'Effect.fnUntraced'];

/**
 * Whether a node holds a call of a file system method outside any function nested in it.
 */
const callsFileSystem = (references: References, visitorKeys: VisitorKeys, node: ESTree.Node): boolean => {
  return Array.some(childNodes(node, visitorKeys), (child) => {
    if (isRuntimeFunction(child)) {
      return false;
    }

    return Boolean.some([isFileSystemCall(references, child), callsFileSystem(references, visitorKeys, child)]);
  });
};

/**
 * Whether a node is a generator function expression.
 */
const isGeneratorFunction = (node: ESTree.Node): boolean => {
  return node.type === 'FunctionExpression' && node.generator;
};

/**
 * Whether a call builds an effect function: `Effect.fn('name')(…)`, `Effect.fn(…)` or `Effect.fnUntraced(…)`.
 */
const buildsEffectFn = (references: References, call: ESTree.CallExpression): boolean => {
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
 * The steps passed after the generator body of an `Effect.fn` or `Effect.fnUntraced` call whose body calls the file
 * system (nested functions left out): each applies to the failure of every such call (#1487).
 */
export const stepsAfterFileSystemBody = (references: References, visitorKeys: VisitorKeys, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  return pipe(
    Option.liftPredicate(call, (candidate) => {
      return buildsEffectFn(references, candidate);
    }),
    Option.flatMap((fn) => {
      return Array.get(fn.arguments, bodyIndex(fn));
    }),
    Option.filter((body) => {
      return isGeneratorFunction(body) && callsFileSystem(references, visitorKeys, body);
    }),
    Option.match({
      onNone: Array.empty<ESTree.Node>,
      onSome: () => {
        return Array.drop(call.arguments, bodyIndex(call) + 1);
      },
    }),
  );
};
