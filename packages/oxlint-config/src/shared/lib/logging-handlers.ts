import { Array, Function, HashSet, Match, Option, type Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from './child-nodes.ts';
import { type ImportedName, isImportedNamed } from './imported-names.ts';
import { localDefinition, localFunction } from './local-function.ts';
import { isRuntimeFunction } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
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
const returnsLog = (references: References, fn: ESTree.Node, logs: Predicate.Predicate<ESTree.Node>): boolean => {
  const returned = returnedExpressions(references.sourceCode, fn);

  if (Array.isReadonlyArrayEmpty(returned)) {
    return false;
  }

  return Array.every(returned, logs);
};

/**
 * Whether a log is in an expression below a node: in a child of it, and for a conditional in both branches (or its
 * test), since a log in one branch leaves the other silent.
 */
const logsBelow = (references: References, node: ESTree.Node, logs: Predicate.Predicate<ESTree.Node>): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ConditionalExpression', (conditional) => {
      return logs(conditional.test) || Array.every([conditional.consequent, conditional.alternate], logs);
    }),
    Match.orElse((other) => {
      return Array.some(childNodes(other, references.sourceCode.visitorKeys), logs);
    }),
  );
};

/**
 * The functions a call hands its value to in sequence: the steps of `value.pipe(f, g)` and `pipe(value, f, g)`, the
 * functions of `Function.flow(f, g)`; none for any other call.
 */
const chainedSteps = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (isReferenceTo(references, call.callee, ['Function.flow'])) {
    return call.arguments;
  }

  return Option.match(pipeCall(references, call), {
    onNone: Array.empty<ESTree.Node>,
    onSome: ({ steps }) => {
      return steps;
    },
  });
};

/**
 * The function of the module a node names, unless it is being read already.
 */
const unreadFunction = (references: References, node: ESTree.Node, reading: HashSet.HashSet<number>): Option.Option<ESTree.Node> => {
  return Option.filter(localFunction(references, node), (fn) => {
    return !HashSet.has(reading, fn.start);
  });
};

/**
 * Whether an expression is, or holds anywhere below it (also inside a nested function), a log effect or a named
 * logging helper, or a call of a function of the module whose returned expressions do, or a pipe or flow into one.
 * `reading` holds the start offsets
 * of the functions being read (an offset, not the node: an Effect set compares by structure, and a node hashed by
 * structure walks the tree through its `parent` links), so that a function that calls itself ends.
 */
const expressionLogs = (references: LoggingReferences, node: ESTree.Node, reading: HashSet.HashSet<number>): boolean => {
  if (isReferenceTo(references, node, LOG_EFFECTS) || isImportedNamed(references, node, references.loggingHandlers)) {
    return true;
  }

  if (node.type === 'CallExpression') {
    const functions = [node.callee, ...chainedSteps(references, node)];

    const calledLogs = Array.some(functions, (callee) => {
      return Option.exists(unreadFunction(references, callee, reading), (fn) => {
        return returnsLog(references, fn, (expression) => {
          return expressionLogs(references, expression, HashSet.add(reading, fn.start));
        });
      });
    });

    if (calledLogs) {
      return true;
    }
  }

  return logsBelow(references, node, (child) => {
    return expressionLogs(references, child, reading);
  });
};

/**
 * Whether a handler logs: it is a log function, or a function (written there, or declared in the same module and passed
 * by name) whose every returned expression has a log effect anywhere in it (`(error) => Effect.logWarning(…).pipe(…)`,
 * `(error) => Effect.gen(function* () { yield* Effect.logWarning(error); })`), or calls such a function of the module
 * (`(error) => logNotRemoved(folder, error)`), or pipes the failure into one (`(error) => error.pipe(problem, unmarked)`,
 * `pipe(error, problem, unmarked)`, `Function.flow(problem, unmarked)`, also bound to a `const`), at any depth. A handler that logs on one returned path only (an `if`
 * that returns a log before a `return Effect.void`, one branch of a conditional) does not count, since the other path
 * swallows silently; nor does a log the handler starts without returning it
 * (`{ Effect.logWarning(error); return Effect.void; }`), nor a function imported from another module, since a rule
 * reads one file, unless the option `loggingHandlers` names it (a handler that is that function, or a call of it, logs).
 */
export const handlerLogs = (references: LoggingReferences, handler: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax(handler);
  const declared = isRuntimeFunction(unwrapped) ? Option.some(unwrapped) : localFunction(references, unwrapped);

  if (Option.isNone(declared)) {
    const flowed = Option.filter(localDefinition(references, unwrapped), (definition) => {
      return definition.type === 'CallExpression' && isReferenceTo(references, definition.callee, ['Function.flow']);
    });

    return expressionLogs(references, Option.getOrElse(flowed, Function.constant(unwrapped)), HashSet.empty());
  }

  const reading = HashSet.make(declared.value.start);

  return returnsLog(references, declared.value, (expression) => {
    return expressionLogs(references, expression, reading);
  });
};
