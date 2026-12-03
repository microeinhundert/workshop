import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The combinators of Effect that drop the result of an effect, and so the `Option` of `Effect.timeoutOption`.
 */
const IGNORING_COMBINATORS = ['Effect.ignore', 'Effect.ignoreCause'];

/**
 * The names of the helpers that ignore a failure and log it, called as a step (`ignoreLogged(Effect.logWarning('…'))`).
 */
const IGNORING_HELPER_NAMES = ['ignoreLogged', 'ignoreCauseLogged'];

/**
 * The name a callee is written with: an identifier (`ignoreLogged`) or the member of a value (`logged.ignoreLogged`).
 */
const calleeName = (callee: ESTree.Node): Option.Option<string> => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.discriminator('type')('MemberExpression', memberName),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether a node is a call of `Effect.timeoutOption`, with the duration alone (a pipe step) or with the effect first.
 */
const isTimeoutOptionCall = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  return call.type === 'CallExpression' && isReferenceTo(references, call.callee, ['Effect.timeoutOption']);
};

/**
 * Whether a step ignores the result: `Effect.ignore` or `Effect.ignoreCause`, called or passed as it is, or a call of a
 * helper named `ignoreLogged` or `ignoreCauseLogged`.
 */
const isIgnoringStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, IGNORING_COMBINATORS)) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  return (
    isReferenceTo(references, step.callee, IGNORING_COMBINATORS) ||
    Option.exists(calleeName(step.callee), (name) => {
      return Array.contains(IGNORING_HELPER_NAMES, name);
    })
  );
};

/**
 * Whether a pipe steps from `Effect.timeoutOption` straight into an ignoring step: the value and the steps in order,
 * each pair of neighbours checked.
 */
const pipesIntoIgnore = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    const chain: readonly ESTree.Node[] = [value, ...steps];

    return Array.some(Array.zip(chain, Array.drop(chain, 1)), ([before, after]) => {
      return isTimeoutOptionCall(references, before) && isIgnoringStep(references, after);
    });
  });
};

/**
 * Whether an ignoring combinator is called data-first on a call of `Effect.timeoutOption`.
 */
const ignoresTimeoutOption = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, IGNORING_COMBINATORS)) {
    return false;
  }

  return pipe(
    Array.head(call.arguments),
    Option.exists((first) => {
      return isTimeoutOptionCall(references, first);
    }),
  );
};

/**
 * Bans `Effect.timeoutOption(…)` piped straight into `Effect.ignore`, `Effect.ignoreCause` or a call named `ignoreLogged`
 * or `ignoreCauseLogged`. The timeout succeeds with `None`, and an ignore drops that `Option` unread, so a timeout is
 * silently a success. Use `Effect.timeout`, which fails with `TimeoutError` that the ignore then handles, or read the
 * `Option` (`Effect.flatMap(Option.match(…))`) before ignoring.
 */
export const noIgnoredTimeoutOption = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!pipesIntoIgnore(references, node) && !ignoresTimeoutOption(references, node)) {
          return;
        }

        context.report({
          messageId: 'ignoredTimeoutOption',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `Effect.timeoutOption` piped straight into an ignore, which turns a timeout into a success.',
    },
    messages: {
      ignoredTimeoutOption:
        '`Effect.timeoutOption` succeeds with `None` on a timeout, and an ignore drops that `Option` unread, so a timeout reads as a success. Use `Effect.timeout`, whose `TimeoutError` the ignore handles, or read the `Option` before ignoring.',
    },
    type: 'problem',
  },
});
