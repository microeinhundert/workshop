import { Array, HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from './child-nodes.ts';
import { localFunction } from './failing-handlers.ts';
import { isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The effects that write a log entry.
 */
const LOG_EFFECTS = ['Effect.log', 'Effect.logDebug', 'Effect.logError', 'Effect.logFatal', 'Effect.logInfo', 'Effect.logTrace', 'Effect.logWarning'];

/**
 * Whether an expression is, or holds anywhere below it (also inside a nested function), a log effect, or a call of a
 * function of the module whose returned expressions do. `reading` holds the start offsets of the functions being read
 * (an offset, not the node: an Effect set compares by structure, and a node hashed by structure walks the tree through
 * its `parent` links), so that a function that calls itself ends.
 */
const expressionLogs = (references: References, node: ESTree.Node, reading: HashSet.HashSet<number>): boolean => {
  if (isReferenceTo(references, node, LOG_EFFECTS)) {
    return true;
  }

  if (node.type === 'CallExpression') {
    const called = Option.filter(localFunction(references, node.callee), (fn) => {
      return !HashSet.has(reading, fn.start);
    });

    const calledLogs = Option.exists(called, (fn) => {
      return Array.some(returnedExpressions(references.sourceCode, fn), (expression) => {
        return expressionLogs(references, expression, HashSet.add(reading, fn.start));
      });
    });

    if (calledLogs) {
      return true;
    }
  }

  return Array.some(childNodes(node, references.sourceCode.visitorKeys), (child) => {
    return expressionLogs(references, child, reading);
  });
};

/**
 * Whether a handler logs: it is a log function, or a function (written there, or declared in the same module and passed
 * by name) with a log effect anywhere in an expression it returns (`(error) => Effect.logWarning(…).pipe(…)`,
 * `(error) => Effect.gen(function* () { yield* Effect.logWarning(error); })`), or whose returned expression calls such
 * a function of the module (`(error) => logNotRemoved(folder, error)`), at any depth. A log the handler starts without
 * returning it (`{ Effect.logWarning(error); return Effect.void; }`) does not count, nor does a function imported from
 * another module, since a rule reads one file.
 */
export const handlerLogs = (references: References, handler: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax(handler);
  const declared = isRuntimeFunction(unwrapped) ? Option.some(unwrapped) : localFunction(references, unwrapped);

  if (Option.isNone(declared)) {
    return isReferenceTo(references, unwrapped, LOG_EFFECTS);
  }

  return Array.some(returnedExpressions(references.sourceCode, declared.value), (expression) => {
    return expressionLogs(references, expression, HashSet.make(declared.value.start));
  });
};
