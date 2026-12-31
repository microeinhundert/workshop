import type { ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, type References } from '../references.ts';

/**
 * The `Semaphore` constructors, whose result a binding holds as a semaphore.
 */
const SEMAPHORE_CONSTRUCTORS = ['Semaphore.make', 'Semaphore.makeUnsafe'];

/**
 * Whether an expression constructs a semaphore, `Semaphore.makeUnsafe(1)` or `Semaphore.make(1)`.
 */
export const isSemaphoreConstruction = (references: References, node: ESTree.Node): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, SEMAPHORE_CONSTRUCTORS);
};
