import { Array, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { bodyIndex } from './effect-fn-body.ts';
import { buildsEffectFn, callsFileSystem } from './file-system-reach.ts';
import type { References } from './references.ts';

/**
 * Whether a node is a generator function expression.
 */
const isGeneratorFunction = (node: ESTree.Node): boolean => {
  return node.type === 'FunctionExpression' && node.generator;
};

/**
 * The steps passed after the generator body of an `Effect.fn` or `Effect.fnUntraced` call whose body reaches the file
 * system, directly or through a function of the module (nested functions left out): each applies to the failure of every
 * such call (#1487, #1499).
 */
export const stepsAfterFileSystemBody = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  return pipe(
    Option.liftPredicate(call, (candidate) => {
      return buildsEffectFn(references, candidate);
    }),
    Option.flatMap((fn) => {
      return Array.get(fn.arguments, bodyIndex(fn));
    }),
    Option.filter((body) => {
      return isGeneratorFunction(body) && callsFileSystem(references, body);
    }),
    Option.match({
      onNone: Array.empty<ESTree.Node>,
      onSome: () => {
        return Array.drop(call.arguments, bodyIndex(call) + 1);
      },
    }),
  );
};
