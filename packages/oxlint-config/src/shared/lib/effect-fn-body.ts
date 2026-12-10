import { Array, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from './node-types.ts';

/**
 * The index of the argument of `Effect.fn` or `Effect.fnUntraced` that holds its body: the second after an options
 * object (`Effect.fn({ self }, function* …)`), else the first.
 */
export const bodyIndex = (call: ESTree.CallExpression): number => {
  if (Option.exists(Array.head(call.arguments), isNodeOfType('ObjectExpression'))) {
    return 1;
  }

  return 0;
};
