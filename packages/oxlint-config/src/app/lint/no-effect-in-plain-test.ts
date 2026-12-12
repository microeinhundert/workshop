import { Array, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { TESTER_FACTORIES, TESTER_MODIFIERS } from '../../shared/lib/vitest-scoped-tests.ts';
import { isVitestIt } from '../../shared/lib/vitest-testers.ts';

/**
 * The modifiers of a plain tester that register a test with the callback it is given: `it.only`, `it.skip`.
 */
const PLAIN_MODIFIERS = [...TESTER_MODIFIERS, 'concurrent', 'sequential', 'todo'];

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
 * Whether a callee registers a test that Vitest runs as a plain function: the tester itself, one of its modifiers
 * (`it.only`) or the function one of its factories returns (`it.each(cases)`). `it.effect`, `it.live`, `it.layer` and
 * the rest are no plain registration.
 */
const isPlainRegistration = (references: References, callee: ESTree.Expression): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return isPlainTester(references, member.object) && isNamedAmong(member, PLAIN_MODIFIERS);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      const { callee: factory } = call;

      if (factory.type !== 'MemberExpression') {
        return false;
      }

      return isPlainTester(references, factory.object) && isNamedAmong(factory, TESTER_FACTORIES);
    }),
    Match.orElse((node) => {
      return isPlainTester(references, node);
    }),
  );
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
 * Whether an expression is an Effect built by the `Effect` namespace: a call of one of its members (`Effect.gen`,
 * `Effect.succeed`) that does not run the effect (`Effect.runPromise` returns a promise), or a method call on such a
 * call (`Effect.succeed(1).pipe(…)`).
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

  return callee.type === 'MemberExpression' && isEffectBuilt(references, callee.object);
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
