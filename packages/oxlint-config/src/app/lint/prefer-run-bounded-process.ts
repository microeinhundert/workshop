import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Where `runProcess` is imported from: its package, and its own module inside that
 * package, which the package's own modules and tests import through the subpath import.
 */
const RUN_PROCESS_MODULES = ['@microeinhundert/effect-kit', '#src/shared/lib/run-process.ts'];

/**
 * The path of `runProcess` below either module.
 */
const RUN_PROCESS = ['runProcess'];

/**
 * The Effect functions that bound an effect by a deadline.
 */
const TIMEOUTS = ['Effect.timeout', 'Effect.timeoutOption', 'Effect.timeoutOrElse'];

/**
 * Whether an expression is a call of `runProcess`.
 */
const isRunProcessCall = (kit: References, node: ESTree.Node): boolean => {
  const written = unwrapSyntax(node);

  return isNodeOfType('CallExpression')(written) && isReferenceTo(kit, written.callee, RUN_PROCESS);
};

/**
 * Whether a node is a call of one of Effect's timeout functions,
 * `Effect.timeout(deadline)` or `Effect.timeout(effect, deadline)`.
 */
const isTimeoutCall = (effect: References, node: ESTree.Node): node is ESTree.CallExpression => {
  const written = unwrapSyntax(node);

  return isNodeOfType('CallExpression')(written) && isReferenceTo(effect, written.callee, TIMEOUTS);
};

/**
 * Whether a call bounds a `runProcess` call: `Effect.timeout(runProcess(…), deadline)`,
 * or a `pipe` of a `runProcess` call with a timeout among its steps.
 */
const boundsProcess = (references: { readonly effect: References; readonly kit: References }, call: ESTree.CallExpression): boolean => {
  const { effect, kit } = references;

  if (isTimeoutCall(effect, call)) {
    return Option.exists(Array.head(call.arguments), (first) => {
      return isRunProcessCall(kit, first);
    });
  }

  return Option.exists(pipeCall(effect, call), ({ steps, value }) => {
    if (!isRunProcessCall(kit, value)) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isTimeoutCall(effect, step);
    });
  });
};

/**
 * Requires `runBoundedProcess(command, deadline)` of `@microeinhundert/effect-kit` to bound a process by a deadline,
 * not `Effect.timeout`, `Effect.timeoutOption`, or `Effect.timeoutOrElse` applied to a `runProcess(…)` call. The
 * timeout stops the process as well (it waits for the finalizers, so the spawner's grace and kill apply); the choice is
 * the one closed outcome of `runBoundedProcess` (`ProcessUnfinished` with a `ProcessTimedOut` reason) in place of a
 * `TimeoutError`, an `Option.none` or an `orElse` that each caller handles in its own way. The rule sees the call piped
 * (`runProcess(x).pipe(…, Effect.timeout(d))`, `pipe(runProcess(x), …)`) or passed (`Effect.timeout(runProcess(x), d)`)
 * to the timeout, `runProcess` imported from the package or from the module of `@microeinhundert/effect-kit` itself; a
 * process started in a variable, a function or a `yield*` first is not followed.
 */
export const preferRunBoundedProcess = defineRule({
  create: (context) => {
    const references = {
      effect: packageReferences(context.sourceCode, 'effect'),
      kit: packageReferences(context.sourceCode, ...RUN_PROCESS_MODULES),
    };

    return {
      CallExpression: (node) => {
        if (!boundsProcess(references, node)) {
          return;
        }

        context.report({
          messageId: 'runBoundedProcess',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `runBoundedProcess` to bound a process by a deadline, not an Effect timeout of `runProcess`.',
    },
    messages: {
      runBoundedProcess:
        "Do not bound `runProcess(…)` with an Effect `timeout` function: the timed-out outcome would be this caller's own `TimeoutError`, `Option.none` or `orElse`. Use `runBoundedProcess(command, deadline)` from `@microeinhundert/effect-kit`, which returns one closed outcome (`ProcessUnfinished`, whose `reason` is a `ProcessTimedOut` among the other ways a process does not finish) to match on.",
    },
    type: 'suggestion',
  },
});
