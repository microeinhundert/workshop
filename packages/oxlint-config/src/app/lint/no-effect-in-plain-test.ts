import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { TESTER_FACTORIES, TESTER_MODIFIERS } from '../../shared/lib/vitest/vitest-scoped-tests.ts';
import { isVitestIt } from '../../shared/lib/vitest/vitest-testers.ts';

/**
 * The modifiers of a plain tester that register a test with the callback it is given: `it.only`, `it.skip`,
 * `it.concurrent`, `it.sequential`, `it.todo` and the rest of `TESTER_MODIFIERS`, also chained (`it.concurrent.skip`).
 */
const PLAIN_MODIFIERS = [...TESTER_MODIFIERS, 'concurrent', 'sequential', 'todo'];

/**
 * The factories of a plain tester whose returned function registers the test: `it.each(cases)` and the rest of
 * `TESTER_FACTORIES`, and Vitest's `it.for(cases)`, which `it.effect` does not have.
 */
const PLAIN_FACTORIES = [...TESTER_FACTORIES, 'for'];

/**
 * Whether a member names one of the given members.
 */
const isNamedAmong = (member: ESTree.MemberExpression, names: readonly string[]): boolean => {
  return Option.exists(memberName(member), (name) => {
    return Array.contains(names, name);
  });
};

/**
 * Whether a node is a function.
 */
const isFunction = (node: ESTree.Node): node is ESTree.ArrowFunctionExpression | ESTree.Function => {
  return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
};

/**
 * Whether a node is a plain tester of Vitest: `it` or `test` (imported from `@effect/vitest`, `vitest` or
 * `vite-plus/test`, a global, or the `it` a `layer(…)` block passes its body).
 */
const isPlainTester = (references: References, node: ESTree.Expression): boolean => {
  return isReferenceTo(references, node, ['test']) || isVitestIt(references, node);
};

/**
 * Whether an expression is a plain tester or a chain of its modifiers: `it`, `it.skip`, `it.concurrent.skip`.
 */
const isPlainModifierChain = (references: References, node: ESTree.Expression): boolean => {
  if (node.type !== 'MemberExpression') {
    return isPlainTester(references, node);
  }

  return isNamedAmong(node, PLAIN_MODIFIERS) && isPlainModifierChain(references, node.object);
};

/**
 * Whether a call is one of a plain tester's factories (`it.each(cases)`, `it.skip.each(cases)`), whose returned
 * function registers the test.
 */
const isPlainFactoryCall = (references: References, call: ESTree.CallExpression): boolean => {
  const { callee: factory } = call;

  if (factory.type !== 'MemberExpression') {
    return false;
  }

  return isNamedAmong(factory, PLAIN_FACTORIES) && isPlainModifierChain(references, factory.object);
};

/**
 * Whether a callee registers a test that Vitest runs as a plain function: the tester itself, a chain of its modifiers
 * (`it.only`, `it.concurrent.skip`) or the function one of its factories returns (`it.each(cases)`). `it.effect`,
 * `it.live`, `it.layer` and the rest are no plain registration.
 */
const isPlainRegistration = (references: References, callee: ESTree.Expression): boolean => {
  if (callee.type !== 'CallExpression') {
    return isPlainModifierChain(references, callee);
  }

  return isPlainFactoryCall(references, callee);
};

/**
 * Whether a function is the callback of a call that registers a plain test.
 */
const isPlainTestCallback = (references: References, callback: ESTree.Node): boolean => {
  const { parent } = callback;

  if (Predicate.isNullish(parent) || parent.type !== 'CallExpression') {
    return false;
  }

  if (!listContainsNode(parent.arguments, callback)) {
    return false;
  }

  return isPlainRegistration(references, parent.callee);
};

/**
 * Whether a call's last argument is one of the `Effect.run…` functions: a `pipe` that ends by running the effect
 * (`Effect.succeed(1).pipe(Effect.runPromise)`) returns a promise.
 */
const endsByRunning = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(Array.last(call.arguments), (argument) => {
    return isReferenceStartingWith(references, argument, 'Effect.run');
  });
};

/**
 * Whether an expression is an Effect built by the `Effect` namespace: a call of one of its members (`Effect.gen`,
 * `Effect.succeed`) that does not run the effect (`Effect.runPromise` returns a promise), or a method call on such a
 * call (`Effect.succeed(1).pipe(…)`) that does not end with an `Effect.run…` step.
 */
const isEffectBuilt = (references: References, expression: ESTree.Node): boolean => {
  const node = unwrapSyntax(expression);

  if (node.type !== 'CallExpression') {
    return false;
  }

  const { callee } = node;

  if (isReferenceStartingWith(references, callee, 'Effect.')) {
    return !isReferenceStartingWith(references, callee, 'Effect.run');
  }

  if (callee.type !== 'MemberExpression' || endsByRunning(references, node)) {
    return false;
  }

  return isEffectBuilt(references, callee.object);
};

/**
 * A returned expression and the function that returns it.
 */
interface Return {
  readonly callback: ESTree.Node;
  readonly returned: ESTree.Node | null | undefined;
}

/**
 * Whether a returned expression is an Effect built by `Effect`, returned by a function that is the callback of a plain
 * test.
 */
const isEffectReturnOfPlainTest = (references: References, { callback, returned }: Return): boolean => {
  if (Predicate.isNullish(returned) || !isFunction(callback)) {
    return false;
  }

  return isPlainTestCallback(references, callback) && isEffectBuilt(references, returned);
};

/**
 * Requires a test whose body is an Effect to be registered with `it.effect` (or `it.live`). A plain `it` or `test`
 * (`it.only`, `it.skip` and `it.each` among them, and the `it` a `layer(…)` block passes its body) hands the callback's
 * return value to Vitest, which awaits only a thenable; an Effect has none, so the test passes without running its
 * body. The rule reports a callback that returns, as its expression body or in a `return`, a call of a member of
 * `Effect` (`Effect.gen(…)`, `Effect.succeed(…).pipe(…)`), except the `Effect.run…` functions, which return a promise.
 */
export const noEffectInPlainTest = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, '@effect/vitest', 'vitest', 'vite-plus/test', 'effect');

    /**
     * Reports a returned expression when it is an Effect and its function is the callback of a plain test.
     */
    const check = (candidate: Return) => {
      const { returned } = candidate;

      if (Predicate.isNullish(returned) || !isEffectReturnOfPlainTest(references, candidate)) {
        return;
      }

      context.report({
        messageId: 'effectInPlainTest',
        node: returned,
      });
    };

    return {
      ArrowFunctionExpression: (node) => {
        if (node.expression) {
          check({
            callback: node,
            returned: node.body,
          });
        }
      },
      ReturnStatement: (node) => {
        check({
          callback: enclosingBoundary(node),
          returned: node.argument,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a plain it/test whose callback returns an Effect; register it with it.effect.',
    },
    messages: {
      effectInPlainTest:
        'This test never runs its body: Vitest awaits only a promise, and an Effect has no `then`, so the test passes without running. Register it with `it.effect("name", () => Effect.gen(…))` (`it.live` for the live clock), or run the Effect and return the promise.',
    },
    type: 'problem',
  },
});
