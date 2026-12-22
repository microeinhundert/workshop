import { Array, pipe } from 'effect';
import type { SourceCode } from 'vite-plus/lint/plugins';

import type { FunctionLike } from './local-definitions.ts';

/**
 * Whether a function never reads what it is given: it takes no parameter, or reads none of those it takes
 * (`(_error) => …`), a destructured one included.
 */
export const readsNoParameter = (sourceCode: SourceCode, fn: FunctionLike): boolean => {
  return pipe(
    sourceCode.getDeclaredVariables(fn),
    Array.filter(({ defs }) => {
      return Array.some(defs, ({ type }) => {
        return type === 'Parameter';
      });
    }),
    Array.every(({ references }) => {
      return !Array.some(references, (reference) => {
        return reference.isRead();
      });
    }),
  );
};
