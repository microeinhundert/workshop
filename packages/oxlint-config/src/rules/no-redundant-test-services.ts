import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../shared/member-name.ts';
import { isQualifiedMember } from '../shared/qualified-member.ts';

/**
 * The test services `it.effect` and `layer(…)` of `@effect/vitest` already provide.
 */
const PROVIDED_SERVICES = ['TestClock.layer', 'TestConsole.layer'];

/**
 * The testers of `@effect/vitest` that run their body in a scope that closes when the test finishes.
 */
const SCOPED_TESTERS = ['effect', 'live', 'scoped'];

/**
 * The body of a call that registers a scoped Effect test: `<tester>.effect`, `.live` or `.scoped` called with the
 * test's name and its body, as `it.live('name', () => …)` or `nodeIt.effect('name', () => …)` of a `layer(…)`; none
 * for any other call.
 */
const scopedTestBody = (node: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const [name, body] = node.arguments;

  const isTester =
    node.callee.type === 'MemberExpression' &&
    node.callee.object.type === 'Identifier' &&
    Option.exists(memberName(node.callee), (tester) => {
      return Array.contains(SCOPED_TESTERS, tester);
    });

  if (!isTester || (name?.type !== 'Literal' && name?.type !== 'TemplateLiteral') || body === undefined) {
    return Option.none();
  }

  return Option.some(body);
};

/**
 * What a test body returns: the expression of an arrow function, or the argument of each `return` directly in the
 * block of a function; nothing for any other node.
 */
const returnedExpressions = (body: ESTree.Node): readonly ESTree.Node[] => {
  if (body.type === 'ArrowFunctionExpression' && body.body.type !== 'BlockStatement') {
    return [body.body];
  }

  if ((body.type !== 'ArrowFunctionExpression' && body.type !== 'FunctionExpression') || body.body === null || body.body.type !== 'BlockStatement') {
    return [];
  }

  return Array.flatMap(body.body.body, (statement) => {
    if (statement.type !== 'ReturnStatement' || statement.argument === null) {
      return [];
    }

    return [statement.argument];
  });
};

/**
 * Whether a node reads `Effect.scoped`.
 */
const isEffectScoped = (node: ESTree.Node): boolean => {
  return isQualifiedMember(node, ['Effect.scoped']);
};

/**
 * Whether a call pipes a value: `value.pipe(…)` or `pipe(value, …)`.
 */
const isPipeCall = (node: ESTree.CallExpression): boolean => {
  return (node.callee.type === 'MemberExpression' && Option.contains(memberName(node.callee), 'pipe')) || (node.callee.type === 'Identifier' && node.callee.name === 'pipe');
};

/**
 * The `Effect.scoped` that directly wraps a returned expression: called on it (`Effect.scoped(body)`), or passed to its
 * `pipe` (`body.pipe(Effect.scoped)`, `pipe(body, Effect.scoped)`).
 */
const wrappingScopes = (node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type === 'CallExpression' && isEffectScoped(node.callee)) {
    return [node.callee];
  }

  if (node.type !== 'CallExpression' || !isPipeCall(node)) {
    return [];
  }

  return Array.filter(node.arguments, isEffectScoped);
};

/**
 * Bans what `@effect/vitest` already gives every Effect test: providing the test clock or test console again, which
 * splits what a test writes from what it reads, and wrapping the body of `it.effect`, `it.live` or `it.scoped` in
 * `Effect.scoped`, which every one of them already runs in a scope that closes when the test finishes.
 */
export const noRedundantTestServices = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const scopes = Option.match(scopedTestBody(node), {
          onNone: () => {
            return [];
          },
          onSome: (body) => {
            return Array.flatMap(returnedExpressions(body), wrappingScopes);
          },
        });

        Array.forEach(scopes, (scope) => {
          context.report({
            messageId: 'redundantTestScope',
            node: scope,
          });
        });
      },
      MemberExpression: (node) => {
        if (!isQualifiedMember(node, PROVIDED_SERVICES)) {
          return;
        }

        context.report({
          messageId: 'redundantTestService',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow TestClock.layer and TestConsole.layer, and Effect.scoped around a test body, which @effect/vitest already provides.',
    },
    messages: {
      redundantTestScope: '`it.effect`, `it.live` and `it.scoped` already run their body in a scope that closes when the test finishes; drop `Effect.scoped`.',
      redundantTestService: '`it.effect` and `layer(…)` already provide the test clock and the test console; read them with `TestClock.*` and `TestConsole.*` without providing another instance.',
    },
    type: 'problem',
  },
});
