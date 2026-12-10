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
 * Whether a call is `source.cancel(…)`, with or without a reason: either returns the promise of the cancel.
 */
const isCancelCall = ({ callee }: ESTree.CallExpression): boolean => {
  return Option.exists(Option.liftPredicate(unwrapSyntax(callee), isNodeOfType('MemberExpression')), (member) => {
    return isMemberNamed(member, 'cancel');
  });
};

/**
 * The Effect constructors whose function the effect waits on: a cancel returned from one is waited for.
 */
const WAITING_CONSTRUCTORS = ['Effect.tryPromise', 'Effect.promise'];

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
 * Whether a function is the function of an `Effect.tryPromise` or `Effect.promise` call: the `try` property of its
 * options or its first argument.
 */
const isTryOfTryPromise = (references: References, candidate: ESTree.Node): boolean => {
  const { parent } = candidate;

  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isReferenceTo(references, call.callee, WAITING_CONSTRUCTORS) && containsNode(Array.head(call.arguments), candidate);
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
            return isReferenceTo(references, callee, WAITING_CONSTRUCTORS);
          }),
        )
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the function a call sits in is the function of an `Effect.tryPromise` or `Effect.promise`.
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
 * Bans waiting for a stream's `cancel(…)` inside the function of an `Effect.tryPromise` or `Effect.promise`: the effect
 * then holds its fiber until storage settles the cancel, which it may never do, so an aborted request hangs on it.
 * `cancelStream` starts the cancel on a detached fiber and returns without waiting.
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
      description: 'Disallow waiting for a stream cancel inside `Effect.tryPromise` or `Effect.promise`; use `cancelStream`.',
    },
    messages: {
      awaitedCancel: 'This effect waits for a `cancel()` that storage may never settle, which holds the fiber that gave the stream up. Release it with `cancelStream` (`shared/lib/cancelled-stream.ts`), or `releasedAssetBody` for a stored asset.',
    },
    type: 'problem',
  },
});
