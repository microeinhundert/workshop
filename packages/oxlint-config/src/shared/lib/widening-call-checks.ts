import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { checkLiteralsArgument } from './literals-argument.ts';
import { checkRecordTypeArguments } from './record-type-arguments.ts';

/**
 * Reports the calls that widen a table of known keys: an Effect `Record` function with explicit type arguments and a
 * `Schema.Literals` over a widened array.
 */
export const checkWideningCall = (context: Context) => {
  return (call: ESTree.CallExpression) => {
    checkRecordTypeArguments(context)(call);
    checkLiteralsArgument(context)(call);
  };
};
