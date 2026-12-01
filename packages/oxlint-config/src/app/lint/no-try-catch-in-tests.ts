import { Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The package whose modules (`Effect.catch`, `Stream.catch`) take a `catch` of their own.
 */
const EFFECT = 'effect';

/**
 * Whether a callee is the `.catch` of a Promise: a member named `catch` of anything but a module of `effect`.
 */
const isPromiseCatch = (references: References, callee: ESTree.Expression): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return isMemberNamed(member, 'catch') && Option.isNone(referencePath(references, member.object));
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans `try` statements and Promise `.catch` calls in tests: a test reads a failure as a value (`Effect.flip`,
 * `Effect.result`, `Effect.exit`) and asserts it, so a failure the test did not expect fails the test instead of being
 * caught, and what it acquires is released by its scope rather than by a `finally`.
 */
export const noTryCatchInTests = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT);

    return {
      CallExpression: (node) => {
        if (!isPromiseCatch(references, node.callee)) {
          return;
        }

        context.report({
          messageId: 'promiseCatch',
          node,
        });
      },
      TryStatement: (node) => {
        context.report({
          messageId: 'tryStatement',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `try` statements and Promise `.catch` calls in tests; read failures as values.',
    },
    messages: {
      promiseCatch:
        'A test reads a failure as a value, so one it did not expect still fails it. Wrap the Promise with `Effect.tryPromise({ catch, try })` and read its outcome with `Effect.flip`, `Effect.result` or `Effect.exit` instead of catching the rejection. For whether it settled: `Effect.tryPromise({ catch, try })`, then `Effect.catchIf` to `Effect.die` every rejection but the expected one, then `Effect.isSuccess`, so a crash still fails the test.',
      tryStatement:
        'A test reads a failure as a value, so one it did not expect still fails it: `Effect.flip` for a typed failure, `Effect.result` for an outcome that may fail, `Effect.exit` for a defect. Release what it acquires with its scope, not a `finally`.',
    },
    type: 'problem',
  },
});
