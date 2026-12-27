import { Array, Option, pipe, type Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The constructors that already run their code only when the effect runs, so a suspend around them defers nothing.
 */
const LAZY_CONSTRUCTORS = ['Effect.gen', 'Effect.promise', 'Effect.sync', 'Effect.try', 'Effect.tryPromise'];

/**
 * Whether a node is a function written in place, whose body runs only when it is called.
 */
const isFunction = (node: ESTree.Node): boolean => {
  const inner = unwrapSyntax(node);

  return inner.type === 'ArrowFunctionExpression' || inner.type === 'FunctionExpression';
};

/**
 * Whether every property of an object literal is a plain property whose value passes the check.
 */
const isObjectOf = (node: ESTree.Node, check: Predicate.Predicate<ESTree.Node>): boolean => {
  const inner = unwrapSyntax(node);

  if (inner.type !== 'ObjectExpression') {
    return false;
  }

  return Array.every(inner.properties, (property) => {
    if (property.type !== 'Property' || property.computed) {
      return false;
    }

    return check(property.value);
  });
};

/**
 * Whether a constructor's argument runs nothing when the effect is built: a function (`Effect.sync(() => …)`), or an
 * object of functions (`Effect.tryPromise({ try, catch })`).
 */
const isDeferredArgument = (node: ESTree.Node): boolean => {
  return isFunction(node) || isObjectOf(node, isFunction);
};

/**
 * Whether an expression is a call of a lazy constructor given only functions, which runs nothing when the effect is
 * built. A `.pipe(…)` on one is none: its steps are evaluated when the effect is built, and whether a step runs code
 * then (a local function, a forward or self reference, a `let` read per run) is not visible in the syntax tree.
 */
const isLazyEffect = (references: References, expression: ESTree.Node): boolean => {
  const call = unwrapSyntax(expression);

  if (call.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, call.callee, LAZY_CONSTRUCTORS) && Array.every(call.arguments, isDeferredArgument);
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
 * `Effect.promise`, `Effect.sync` or `Effect.gen`, given only functions, or `{ try, catch }` of functions, and no
 * `.pipe(…)`): those run their functions only when the effect runs, so the suspend defers nothing and a reader looks
 * for a deferral that is not there. Those constructors defer their functions, never their other arguments, and a pipe's
 * steps are evaluated when the effect is built (a recursion guard, `.pipe(Effect.andThen(loop))`, a fresh resource per
 * run, `.pipe(Effect.provideService(Registry, freshRegistry()))`), so the rule leaves every other shape alone: it
 * misses some redundant suspends rather than report one that is not.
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
        'Drop the `Effect.suspend`: `Effect.tryPromise`, `Effect.try`, `Effect.promise`, `Effect.sync` and `Effect.gen` given only functions already run them only when the effect runs, so the suspend defers nothing. Keep `Effect.suspend` for a thunk that branches into different effects, passes another argument, or adds a `.pipe(…)`, whose steps are evaluated when the effect is built.',
    },
    type: 'suggestion',
  },
});
