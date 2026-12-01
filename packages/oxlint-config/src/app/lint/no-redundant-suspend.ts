import { Array, Function, Match, Option, pipe, type Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { returnedExpression } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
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
 * Whether evaluating an argument runs no code: a function, a literal, a name, a member read of names
 * (`Effect.failCause`) or an object of such values.
 */
const isInertArgument = (node: ESTree.Node): boolean => {
  const inner = unwrapSyntax(node);

  return Match.value(inner).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', 'Identifier', 'Literal', Function.constTrue),
    Match.discriminator('type')('MemberExpression', (member) => {
      return !member.computed && isInertArgument(member.object);
    }),
    Match.discriminator('type')('ObjectExpression', (object) => {
      return isObjectOf(object, isInertArgument);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a step of a `.pipe(…)` runs no code of its own when the effect is built: an inert value (`Effect.asVoid`), or a
 * call of an Effect function given only inert arguments (`Effect.catch(Effect.failCause)`, not
 * `Effect.andThen(loop(n + 1))`, whose argument builds the next effect at once).
 */
const isInertStep = (references: References, step: ESTree.Node): boolean => {
  const inner = unwrapSyntax(step);

  if (inner.type !== 'CallExpression') {
    return isInertArgument(inner);
  }

  return Option.isSome(referencePath(references, inner.callee)) && Array.every(inner.arguments, isInertArgument);
};

/**
 * Whether a call is a lazy constructor given only arguments that run nothing when the effect is built.
 */
const isLazyConstruction = (references: References, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(references, call.callee, LAZY_CONSTRUCTORS) && Array.every(call.arguments, isDeferredArgument);
};

/**
 * Whether an expression builds an effect that is lazy already and runs nothing when built: a lazy constructor given
 * only functions, or a `.pipe(…)` of inert steps on one.
 */
const isLazyEffect = (references: References, expression: ESTree.Node): boolean => {
  const call = unwrapSyntax(expression);

  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isLazyConstruction(references, call)) {
    return true;
  }

  if (call.callee.type !== 'MemberExpression' || !isMemberNamed(call.callee, 'pipe')) {
    return false;
  }

  return (
    Array.every(call.arguments, (step) => {
      return isInertStep(references, step);
    }) && isLazyEffect(references, call.callee.object)
  );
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
 * `Effect.promise`, `Effect.sync` or `Effect.gen`, given only functions, with or without a `.pipe(…)` of combinators
 * given only functions, literals or names): those run their functions only when the effect runs, so the suspend defers
 * nothing and a reader looks for a deferral that is not there. Those constructors defer their functions, never their
 * arguments, and a pipe's steps are evaluated when the effect is built, so a suspend around a call among them (a
 * recursion guard, `Effect.andThen(loop(n + 1))`, or a fresh resource per run, `freshRegistry()`) is kept.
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
        'Drop the `Effect.suspend`: `Effect.tryPromise`, `Effect.try`, `Effect.promise`, `Effect.sync` and `Effect.gen` given functions already run them only when the effect runs, so the suspend defers nothing. Keep `Effect.suspend` for a thunk that branches into different effects or passes a call whose result must be built per run.',
    },
    type: 'suggestion',
  },
});
