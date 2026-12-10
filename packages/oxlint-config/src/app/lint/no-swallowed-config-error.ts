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
const SWALLOWING_HANDLERS = [
  'Effect.catch',
  'Effect.catchCause',
  'Effect.catchCauseFilter',
  'Effect.catchCauseIf',
  'Effect.catchEager',
  'Effect.catchFilter',
  'Effect.catchIf',
  'Effect.exit',
  'Effect.ignore',
  'Effect.ignoreCause',
  'Effect.match',
  'Effect.matchCause',
  'Effect.matchCauseEager',
  'Effect.matchCauseEffect',
  'Effect.matchCauseEffectEager',
  'Effect.matchEager',
  'Effect.matchEffect',
  'Effect.option',
  'Effect.orElseSucceed',
  'Effect.result',
];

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
 * Whether an argument names the `ConfigError` tag: the string itself, or an array of tags that has it.
 */
const namesConfigError = (tags: ESTree.Node): boolean => {
  if (isStringLiteral(tags)) {
    return tags.value === CONFIG_ERROR_TAG;
  }

  if (tags.type !== 'ArrayExpression') {
    return false;
  }

  return Array.some(tags.elements, (element) => {
    return isStringLiteral(element) && element.value === CONFIG_ERROR_TAG;
  });
};

/**
 * Whether an argument is a tag or an array of tags, which tells the arguments of `catchTag` from the effect a
 * data-first call starts with.
 */
const isTagArgument = (argument: ESTree.Node): boolean => {
  return isStringLiteral(argument) || argument.type === 'ArrayExpression';
};

/**
 * Whether a call is `Effect.catchTag('ConfigError', …)` or `Effect.catchTag(['ConfigError', …], …)`, piped or
 * data-first, or has an `orElse` fallback (a second function after the tag), which catches every unmatched tag.
 */
const isCatchTagOfConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTag'])) {
    return false;
  }

  const tagIndex = Array.findFirstIndex(call.arguments, isTagArgument);

  if (Option.isNone(tagIndex)) {
    return false;
  }

  const fromTag = Array.drop(call.arguments, tagIndex.value);

  return Option.exists(Array.head(fromTag), namesConfigError) || fromTag.length > 2;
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
 * Whether a call is `Effect.catchTags({ ConfigError: … })`, piped or data-first, or has an `orElse` fallback (a
 * function after the handler object), which catches every unmatched tag.
 */
const isCatchTagsOfConfigError = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.catchTags'])) {
    return false;
  }

  const handlersIndex = Array.findFirstIndex(call.arguments, (argument) => {
    return argument.type === 'ObjectExpression';
  });

  if (Option.isNone(handlersIndex)) {
    return false;
  }

  const fromHandlers = Array.drop(call.arguments, handlersIndex.value);

  return Option.exists(Array.head(fromHandlers), hasConfigErrorHandler) || fromHandlers.length > 1;
};

/**
 * Whether a node is a handler that swallows a failure: `Effect.orElseSucceed(…)`, `Effect.ignore`, `Effect.catch(…)`,
 * or `Effect.catchTag('ConfigError', …)`, called or passed as it is.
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
 * `Effect.ignore`, `Effect.exit`, `Effect.match` (and its `Eager`, `Effect`, `Cause`, `CauseEager`, `CauseEffect` and
 * `CauseEffectEager` forms), `Effect.catch` (and its `Eager`, `If`, `Filter`, `CauseIf` and `CauseFilter` forms),
 * `Effect.catchTag('ConfigError', …)` or `Effect.catchTags({ ConfigError })`, or either of those two with an `orElse`
 * fallback. `Config.option` turns only a missing setting into `None`; a value that is present but invalid, or a source
 * that errors, still fails, and swallowing that failure treats a wrong value as unset, which shows up later as a
 * failure of whatever the setting configures. Map the failure to a typed one that names the setting
 * (`Effect.mapError`).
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
