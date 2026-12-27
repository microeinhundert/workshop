import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The combinators of Effect that drop the result of an effect and, given a `log` option, log the failure they drop.
 */
const IGNORING_COMBINATORS = ['Effect.ignore', 'Effect.ignoreCause'];

/**
 * The option of `Effect.ignore` and `Effect.ignoreCause` that logs the failure they drop.
 */
const LOG_OPTION = 'log';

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
 * Whether an argument is an object with a `log` property (`{ log: true }`), the option that makes an ignore log the
 * failure it drops.
 */
const isLogOption = (node: ESTree.Node): boolean => {
  const options = unwrapSyntax(node);

  if (options.type !== 'ObjectExpression') {
    return false;
  }

  return Array.some(options.properties, (property) => {
    if (property.type !== 'Property') {
      return false;
    }

    return Option.contains(staticKeyName(property), LOG_OPTION);
  });
};

/**
 * Whether a call of `Effect.ignore` or `Effect.ignoreCause` passes the `log` option.
 */
const isLoggingIgnoreCall = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, call.callee, IGNORING_COMBINATORS) && Array.some(call.arguments, isLogOption);
};

/**
 * Whether a step ignores the result and logs the failure: `Effect.ignore` or `Effect.ignoreCause` called with a `log`
 * option, or a call of a helper named `ignoreLogged` or `ignoreCauseLogged`.
 */
const isIgnoringStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (step.type !== 'CallExpression') {
    return false;
  }

  return (
    isLoggingIgnoreCall(references, step) ||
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
  if (!isLoggingIgnoreCall(references, call)) {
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
 * Bans `Effect.timeoutOption(…)` piped straight into a logging ignore: `Effect.ignore` or `Effect.ignoreCause` with a
 * `log` option, or a call named `ignoreLogged` or `ignoreCauseLogged`. The timeout succeeds with `None`, and the ignore
 * drops that `Option` unread, so a timeout is silently a success where a failure would have been logged. Use
 * `Effect.timeout`, whose `TimeoutError` the ignore then logs, or read the `Option` (`Effect.flatMap(Option.match(…))`)
 * before ignoring. A plain `Effect.ignore` logs nothing either way, so it is left alone.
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
      description: 'Disallow `Effect.timeoutOption` piped straight into a logging ignore, which turns a logged timeout into a silent success.',
    },
    messages: {
      ignoredTimeoutOption:
        '`Effect.timeoutOption` succeeds with `None` on a timeout, and this ignore drops that `Option` unread, so a timeout that would have been logged as a failure passes silently. Use `Effect.timeout`, whose `TimeoutError` the ignore logs, or read the `Option` before ignoring.',
    },
    type: 'problem',
  },
});
