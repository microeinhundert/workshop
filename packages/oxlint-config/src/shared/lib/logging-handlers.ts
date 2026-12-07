import { Array, HashSet, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from './child-nodes.ts';
import { type ImportedName, isImportedNamed } from './imported-names.ts';
import { localFunction } from './local-function.ts';
import { isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The references of a rule that takes the logging helpers imported from other modules (a rule reads one file, so it
 * cannot see into the module). Optional, so that the references of another rule need not carry it.
 */
export interface LoggingReferences extends References {
  readonly loggingHandlers?: readonly ImportedName[];
}

/**
 * The effects that write a log entry at a level the default minimum level lets through: `logDebug` and `logTrace` are
 * filtered out unless the program lowers the level, so they leave a swallowed failure silent.
 */
const LOG_EFFECTS = ['Effect.log', 'Effect.logError', 'Effect.logFatal', 'Effect.logInfo', 'Effect.logWarning'];

/**
 * Whether every expression a function returns logs (a function that returns nothing does not).
 */
const returnsLog = (references: LoggingReferences, fn: ESTree.Node, reading: HashSet.HashSet<number>): boolean => {
  const returned = returnedExpressions(references.sourceCode, fn);

  if (Array.isReadonlyArrayEmpty(returned)) {
    return false;
  }

  return Array.every(returned, (expression) => {
    return expressionLogs(references, expression, reading);
  });
};

/**
 * Whether an expression is, or holds anywhere below it (also inside a nested function), a log effect, or a call of a
 * function of the module whose returned expressions do. `reading` holds the start offsets of the functions being read
 * (an offset, not the node: an Effect set compares by structure, and a node hashed by structure walks the tree through
 * its `parent` links), so that a function that calls itself ends.
 */
const expressionLogs = (references: LoggingReferences, node: ESTree.Node, reading: HashSet.HashSet<number>): boolean => {
  if (isReferenceTo(references, node, LOG_EFFECTS) || isImportedNamed(references, node, references.loggingHandlers)) {
    return true;
  }

  if (node.type === 'CallExpression') {
    const called = Option.filter(localFunction(references, node.callee), (fn) => {
      return !HashSet.has(reading, fn.start);
    });

    const calledLogs = Option.exists(called, (fn) => {
      return returnsLog(references, fn, HashSet.add(reading, fn.start));
    });

    if (calledLogs) {
      return true;
    }
  }

  if (node.type === 'ConditionalExpression') {
    return expressionLogs(references, node.test, reading) || (expressionLogs(references, node.consequent, reading) && expressionLogs(references, node.alternate, reading));
  }

  return Array.some(childNodes(node, references.sourceCode.visitorKeys), (child) => {
    return expressionLogs(references, child, reading);
  });
};

/**
 * Whether a handler logs: it is a log function, or a function (written there, or declared in the same module and passed
 * by name) whose every returned expression has a log effect anywhere in it (`(error) => Effect.logWarning(…).pipe(…)`,
 * `(error) => Effect.gen(function* () { yield* Effect.logWarning(error); })`), or calls such a function of the module
 * (`(error) => logNotRemoved(folder, error)`), at any depth. A handler that logs on one returned path only (an `if`
 * that returns a log before a `return Effect.void`, one branch of a conditional) does not count, since the other path
 * swallows silently; nor does a log the handler starts without returning it
 * (`{ Effect.logWarning(error); return Effect.void; }`), nor a function imported from another module, since a rule
 * reads one file, unless the option `loggingHandlers` names it (a handler that is that function, or a call of it, logs).
 */
export const handlerLogs = (references: LoggingReferences, handler: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax(handler);
  const declared = isRuntimeFunction(unwrapped) ? Option.some(unwrapped) : localFunction(references, unwrapped);

  if (Option.isNone(declared)) {
    return expressionLogs(references, unwrapped, HashSet.empty());
  }

  return returnsLog(references, declared.value, HashSet.make(declared.value.start));
};
