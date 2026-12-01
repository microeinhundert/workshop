import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { containsNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether a call is `source.cancel()`, a cancel that takes no argument.
 */
const isCancelCall = ({ arguments: passed, callee }: ESTree.CallExpression): boolean => {
  return (
    Array.isReadonlyArrayEmpty(passed) &&
    Option.exists(Option.liftPredicate(unwrapSyntax(callee), isNodeOfType('MemberExpression')), (member) => {
      return isMemberNamed(member, 'cancel');
    })
  );
};

/**
 * Whether a call's value is waited for: it is awaited, returned from a block, or the body of an arrow function.
 */
const isWaitedFor = (call: ESTree.CallExpression): boolean => {
  return Match.value(call.parent).pipe(
    Match.discriminator('type')('AwaitExpression', 'ReturnStatement', Function.constTrue),
    Match.discriminator('type')('ArrowFunctionExpression', ({ body }) => {
      return body === call;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a function is the `try` of an `Effect.tryPromise` call, given as the property of its options or as its
 * first argument.
 */
const isTryOfTryPromise = (references: References, candidate: ESTree.Node): boolean => {
  const { parent } = candidate;

  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isReferenceTo(references, call.callee, ['Effect.tryPromise']) && containsNode(Array.head(call.arguments), candidate);
    }),
    Match.discriminator('type')('Property', (property) => {
      return (
        Option.contains(
          staticKeyName({
            computed: property.computed,
            key: property.key,
          }),
          'try',
        ) &&
        pipe(
          Option.fromNullishOr(property.parent?.parent),
          Option.filter(isNodeOfType('CallExpression')),
          Option.exists(({ callee }) => {
            return isReferenceTo(references, callee, ['Effect.tryPromise']);
          }),
        )
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the function a call sits in is the `try` of an `Effect.tryPromise`.
 */
const inTryPromise = (references: References, call: ESTree.CallExpression): boolean => {
  return pipe(
    Array.findFirst(ancestorsBelowProgram(call), isFunctionLike),
    Option.exists((enclosing) => {
      return isTryOfTryPromise(references, enclosing);
    }),
  );
};

/**
 * Bans waiting for a stream's `cancel()` inside the `try` of an `Effect.tryPromise`: the effect then holds its fiber
 * until storage settles the cancel, which it may never do, so an aborted request hangs on it. `cancelStream` starts
 * the cancel on a detached fiber and returns without waiting.
 */
export const noAwaitedStreamCancel = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isCancelCall(node) || !isWaitedFor(node) || !inTryPromise(references, node)) {
          return;
        }

        context.report({
          messageId: 'awaitedCancel',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow waiting for a stream cancel inside `Effect.tryPromise`; use `cancelStream`.',
    },
    messages: {
      awaitedCancel: 'This `Effect.tryPromise` waits for a `cancel()` that storage may never settle, which holds the fiber that gave the stream up. Release it with `cancelStream` (`shared/lib/cancelled-stream.ts`), or `releasedAssetBody` for a stored asset.',
    },
    type: 'problem',
  },
});
