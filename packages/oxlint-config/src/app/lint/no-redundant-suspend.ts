import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { returnedExpression } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The constructors that already run their code only when the effect runs, so a suspend around them defers nothing.
 */
const LAZY_CONSTRUCTORS = ['Effect.gen', 'Effect.promise', 'Effect.sync', 'Effect.try', 'Effect.tryPromise'];

/**
 * Whether an expression builds an effect that is lazy already: a call of a lazy constructor, or a `.pipe(…)` on one.
 */
const isLazyEffect = (references: References, expression: ESTree.Node): boolean => {
  const call = unwrapSyntax(expression);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isReferenceTo(references, call.callee, LAZY_CONSTRUCTORS)) {
    return true;
  }

  if (call.callee.type !== 'MemberExpression' || !isMemberNamed(call.callee, 'pipe')) {
    return false;
  }

  return isLazyEffect(references, call.callee.object);
};

/**
 * Whether a suspend's thunk only returns an effect that is lazy already. A thunk that branches into different effects,
 * the documented use that unifies their types, returns no single expression and is none.
 */
const suspendsLazyEffect = (references: References, call: ESTree.CallExpression): boolean => {
  return pipe(
    Array.head(call.arguments),
    Option.filter(isNodeOfType('ArrowFunctionExpression')),
    Option.flatMap(returnedExpression),
    Option.exists((returned) => {
      return isLazyEffect(references, returned);
    }),
  );
};

/**
 * Bans an `Effect.suspend` whose thunk only returns an effect that is lazy already (`Effect.tryPromise`, `Effect.try`,
 * `Effect.promise`, `Effect.sync` or `Effect.gen`, with or without a `.pipe(…)`): those run their code only when the
 * effect runs, so the suspend defers nothing and a reader looks for a deferral that is not there.
 */
export const noRedundantSuspend = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Effect.suspend']) || !suspendsLazyEffect(references, node)) {
          return;
        }

        context.report({
          messageId: 'redundantSuspend',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Ban an `Effect.suspend` whose thunk only returns an effect that is lazy already.',
    },
    messages: {
      redundantSuspend:
        'Drop the `Effect.suspend`: `Effect.tryPromise`, `Effect.try`, `Effect.promise`, `Effect.sync` and `Effect.gen` already run their code only when the effect runs, so the suspend defers nothing. Keep `Effect.suspend` for a thunk that branches into different effects or builds one from a value read when it runs.',
    },
    type: 'suggestion',
  },
});
