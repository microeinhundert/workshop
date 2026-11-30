import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { isStringLiteral } from '../../shared/lib/tagged-values.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The handlers that turn any failure into a value, or drop it: a Config error that goes through one is no longer a
 * failure.
 */
const SWALLOWING_HANDLERS = ['Effect.catch', 'Effect.catchCause', 'Effect.catchEager', 'Effect.catchFilter', 'Effect.catchIf', 'Effect.ignore', 'Effect.ignoreCause', 'Effect.option', 'Effect.orElseSucceed', 'Effect.result'];

/**
 * The tag of the failure a configuration read has.
 */
const CONFIG_ERROR_TAG = 'ConfigError';

/**
 * Whether a node reads configuration: a call or a member of `Config` (`Config.option(Config.string('NAME'))`).
 */
const isConfigRead = (references: References, node: ESTree.Node): boolean => {
  const read = unwrapSyntax(node);

  return Match.value(read).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceStartingWith(references, callee, 'Config.');
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isReferenceStartingWith(references, member, 'Config.');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call is `Effect.catchTag('ConfigError', …)`.
 */
const isCatchTagOfConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), (tag) => {
    return isStringLiteral(tag) && tag.value === CONFIG_ERROR_TAG;
  });
};

/**
 * Whether an argument is an object with a handler for the `ConfigError` tag.
 */
const hasConfigErrorHandler = (handlers: ESTree.Node): boolean => {
  if (handlers.type !== 'ObjectExpression') {
    return false;
  }

  return Array.some(handlers.properties, (property) => {
    return property.type === 'Property' && Option.contains(staticKeyName(property), CONFIG_ERROR_TAG);
  });
};

/**
 * Whether a call is `Effect.catchTags({ ConfigError: … })`.
 */
const isCatchTagsOfConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTags'])) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), hasConfigErrorHandler);
};

/**
 * Whether a node is a handler that swallows a failure: `Effect.orElseSucceed(…)`, `Effect.ignore`, `Effect.catch(…)`, or
 * `Effect.catchTag('ConfigError', …)`, called or passed as it is.
 */
const isSwallowingStep = (references: References, node: ESTree.Node): boolean => {
  const step = unwrapSyntax(node);

  if (isReferenceTo(references, step, SWALLOWING_HANDLERS)) {
    return true;
  }

  if (step.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, step.callee, SWALLOWING_HANDLERS)) {
    return true;
  }

  return isCatchTagOfConfigError(references, step) || isCatchTagsOfConfigError(references, step);
};

/**
 * Whether a call swallows the failure of a configuration read: a `pipe` of a read through such a handler, or such a
 * handler called data-first on a read.
 */
const swallowsConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  const piped = Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (!isConfigRead(references, value)) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isSwallowingStep(references, step);
    });
  });

  const dataFirst = pipe(
    Array.head(call.arguments),
    Option.exists((first) => {
      return isSwallowingStep(references, call) && isConfigRead(references, first);
    }),
  );

  if (piped || dataFirst) {
    return true;
  }

  return isReferenceTo(references, call.callee, ['Config.orElse']);
};

/**
 * Bans swallowing the failure of a configuration read: a `Config.*` effect piped into `Effect.orElseSucceed`,
 * `Effect.orElse`, `Effect.ignore`, `Effect.catch` (and its `Eager`, `If` and `Filter` forms) or
 * `Effect.catchTag('ConfigError', …)`. `Config.option` turns only a missing setting into `None`; a value that is
 * present but invalid, or a source that errors, still fails, and swallowing that failure treats a wrong value as unset,
 * which shows up later as a failure of whatever the setting configures. Map the failure to a typed one that names the
 * setting (`Effect.mapError`).
 */
export const noSwallowedConfigError = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!swallowsConfigError(references, node)) {
          return;
        }

        context.report({
          messageId: 'swallowedConfigError',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow swallowing the failure of a Config read into a default or ignoring it.',
    },
    messages: {
      swallowedConfigError:
        'This turns the failure of a configuration read into a default or drops it, so a setting that is present but invalid reads as unset and fails later, far from its cause. `Config.option` already turns a missing setting into `None`; map any other failure to a typed one that names the setting, with `Effect.mapError`.',
    },
    type: 'problem',
  },
});
