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
const SCOPED_TESTERS = ['effect', 'live'];

/**
 * The modifiers of a tester that register a test directly: `it.effect.skip('name', …)`.
 */
const TESTER_MODIFIERS = ['fails', 'only', 'skip'];

/**
 * The modifiers of a tester that take an argument and return the function that registers a test:
 * `it.effect.skipIf(condition)('name', …)`, `it.effect.each(cases)('name', …)`.
 */
const TESTER_FACTORIES = ['each', 'runIf', 'skipIf'];

/**
 * Whether a node reads one of the given members of a node that passes `isOwner`.
 */
const isMemberOf = (node: ESTree.Node, names: readonly string[], isOwner: (owner: ESTree.Node) => boolean): boolean => {
  return (
    node.type === 'MemberExpression' &&
    isOwner(node.object) &&
    Option.exists(memberName(node), (name) => {
      return Array.contains(names, name);
    })
  );
};

/**
 * Whether a node reads a scoped tester: `<it>.effect` or `<it>.live`, where `<it>` is the `it` of `@effect/vitest` or
 * the one a `layer(…)` block passes its body, as `nodeIt.effect`.
 */
const isScopedTester = (node: ESTree.Node): boolean => {
  return isMemberOf(node, SCOPED_TESTERS, (owner) => {
    return owner.type === 'Identifier';
  });
};

/**
 * Whether a callee registers a scoped Effect test: a scoped tester itself, one of its modifiers (`.skip`, `.only`,
 * `.fails`), or the function one of its factories returns (`.skipIf(c)`, `.runIf(c)`, `.each(cases)`).
 */
const isScopedTestRegistration = (callee: ESTree.Node): boolean => {
  return isScopedTester(callee) || isMemberOf(callee, TESTER_MODIFIERS, isScopedTester) || (callee.type === 'CallExpression' && isMemberOf(callee.callee, TESTER_FACTORIES, isScopedTester));
};

/**
 * The body of a call that registers a scoped Effect test: a scoped tester, or one of its modifiers or factories, called
 * with the test's name and its body, as `it.live('name', () => …)`, `it.effect.each(cases)('name', (c) => …)` or
 * `nodeIt.effect('name', () => …)` of a `layer(…)`; none for any other call.
 */
const scopedTestBody = (node: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const [name, body] = node.arguments;

  if (!isScopedTestRegistration(node.callee) || (name?.type !== 'Literal' && name?.type !== 'TemplateLiteral') || body === undefined) {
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
 * Whether a call pipes a value through the function `pipe`: `pipe(value, …)`.
 */
const isPipeFunctionCall = (node: ESTree.CallExpression): boolean => {
  return node.callee.type === 'Identifier' && node.callee.name === 'pipe';
};

/**
 * Whether a call pipes a value: `value.pipe(…)` or `pipe(value, …)`.
 */
const isPipeCall = (node: ESTree.CallExpression): boolean => {
  return (node.callee.type === 'MemberExpression' && Option.contains(memberName(node.callee), 'pipe')) || isPipeFunctionCall(node);
};

/**
 * The steps a pipe call passes its value through: the arguments of `value.pipe(…)`, the arguments after the value of
 * `pipe(value, …)`.
 */
const pipedSteps = (node: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (isPipeFunctionCall(node)) {
    return Array.drop(node.arguments, 1);
  }

  return node.arguments;
};

/**
 * Whether a node calls `Effect.provide`.
 */
const isProvideCall = (node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isQualifiedMember(node.callee, ['Effect.provide']);
};

/**
 * The `Effect.scoped` that directly wraps a returned expression: called on it (`Effect.scoped(body)`), or the last step
 * of its `pipe` but for trailing `Effect.provide(…)` (`body.pipe(Effect.scoped)`, `pipe(body, Effect.scoped,
 * Effect.provide(layer))`). An `Effect.scoped` followed by any other step closes its scope before the test ends.
 */
const wrappingScopes = (node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type === 'CallExpression' && isEffectScoped(node.callee)) {
    return [node.callee];
  }

  if (node.type !== 'CallExpression' || !isPipeCall(node)) {
    return [];
  }

  const lastStep = Array.findLast(pipedSteps(node), (step) => {
    return !isProvideCall(step);
  });

  return Option.toArray(Option.filter(lastStep, isEffectScoped));
};

/**
 * Bans what `@effect/vitest` already gives every Effect test: providing the test clock or test console again, which
 * splits what a test writes from what it reads, and wrapping the body of `it.effect` or `it.live` in `Effect.scoped`,
 * which both of them already run in a scope that closes when the test finishes.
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
      redundantTestScope: '`it.effect` and `it.live` already run their body in a scope that closes when the test finishes; drop `Effect.scoped`.',
      redundantTestService: '`it.effect` and `layer(…)` already provide the test clock and the test console; read them with `TestClock.*` and `TestConsole.*` without providing another instance.',
    },
    type: 'problem',
  },
});
