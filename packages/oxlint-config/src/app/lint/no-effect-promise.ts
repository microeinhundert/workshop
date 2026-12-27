import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type BannedMembers, bannedReads } from '../../shared/lib/banned-members.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * `Effect.promise`, banned wherever it is read.
 */
const EFFECT_PROMISE: BannedMembers = {
  description: 'Disallow Effect.promise; wrap a foreign Promise with Effect.tryPromise and a typed catch.',
  members: ['Effect.promise'],
  message:
    "A rejection of this Promise becomes a defect. Use `Effect.tryPromise({ try, catch })` with a tagged failure (or `io(() => …)`), or, where the boundary reports the rejection as a defect, `Effect.tryPromise({ catch: Cause.die, try }).pipe(Effect.catch(Effect.failCause))`: that is the form for a loader whose rejection is a defect (a dynamic import of a bundled chunk), `Effect.tryPromise({ catch: Cause.die, try: () => import('./chunk.js') })` followed by `Effect.catch(Effect.failCause)`.",
};

/**
 * Whether a property of an options object is `catch: Cause.die`.
 */
const isDieCatch = (references: References, property: ESTree.Node): boolean => {
  if (property.type !== 'Property' || !Option.contains(staticKeyName(property), 'catch')) {
    return false;
  }

  return isReferenceTo(references, property.value, ['Cause.die']);
};

/**
 * Whether the options of an `Effect.tryPromise` call name `Cause.die` as their `catch`.
 */
const catchesWithDie = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(Array.head(call.arguments), (options) => {
    if (options.type !== 'ObjectExpression') {
      return false;
    }

    return Array.some(options.properties, (property) => {
      return isDieCatch(references, property);
    });
  });
};

/**
 * Whether a piped step is `Effect.catch(Effect.failCause)`, which turns the `Cause` in the error channel into the
 * defect it holds.
 */
const isFailCauseCatch = (references: References, step: ESTree.Node): boolean => {
  if (step.type !== 'CallExpression' || !isReferenceTo(references, step.callee, ['Effect.catch'])) {
    return false;
  }

  return Array.some(step.arguments, (argument) => {
    return isReferenceTo(references, argument, ['Effect.failCause']);
  });
};

/**
 * Whether a call is piped through `Effect.catch(Effect.failCause)`, as `call.pipe(…)` or `pipe(call, …)`.
 */
const isCaughtAsDefect = (references: References, call: ESTree.CallExpression): boolean => {
  const { parent } = call;
  const piping = parent.type === 'MemberExpression' && parent.object === call ? parent.parent : parent;

  if (piping.type !== 'CallExpression') {
    return false;
  }

  return Option.exists(pipeCall(references, piping), ({ steps, value }) => {
    if (value !== call) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isFailCauseCatch(references, step);
    });
  });
};

/**
 * Whether a call is `Effect.tryPromise` with `catch: Cause.die` that no `Effect.catch(Effect.failCause)` follows.
 */
const leavesCauseInErrorChannel = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, call.callee, ['Effect.tryPromise']) || !catchesWithDie(references, call)) {
    return false;
  }

  return !isCaughtAsDefect(references, call);
};

/**
 * Bans `Effect.promise`, which turns a rejection into a defect; Effect documents it for Promises that cannot reject,
 * which no rule can verify. A foreign Promise names its failure through `Effect.tryPromise` instead. A `tryPromise`
 * whose `catch` is `Cause.die` puts the `Cause` in the error channel, not a defect, so it must be piped through
 * `Effect.catch(Effect.failCause)`, which fails with that cause and so dies.
 */
export const noEffectPromise = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ...bannedReads(context, EFFECT_PROMISE, 'effectPromise'),
      CallExpression: (node) => {
        if (!leavesCauseInErrorChannel(references, node)) {
          return;
        }

        context.report({
          messageId: 'dieInErrorChannel',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: EFFECT_PROMISE.description,
    },
    messages: {
      dieInErrorChannel: 'With `catch: Cause.die`, a rejection becomes a `Cause` in the error channel, not a defect. Pipe the call through `Effect.catch(Effect.failCause)`: `Effect.tryPromise({ catch: Cause.die, try }).pipe(Effect.catch(Effect.failCause))`.',
      effectPromise: EFFECT_PROMISE.message,
    },
    type: 'problem',
  },
});
