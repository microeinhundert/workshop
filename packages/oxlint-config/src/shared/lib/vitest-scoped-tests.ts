import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { isNodeOfType } from './node-types.ts';
import { isReferenceTo } from './references.ts';
import { isVitestIt, type VitestReferences } from './vitest-testers.ts';

/**
 * The testers of `@effect/vitest` that run their body in a scope that closes when the run ends: when the test finishes,
 * or after each generated sample for their `.prop`.
 */
const SCOPED_TESTERS = ['effect', 'live'];

/**
 * The modifiers of a tester that register a test directly: `it.effect.skip('name', …)`.
 */
export const TESTER_MODIFIERS = ['fails', 'only', 'skip'];

/**
 * The modifiers of a tester that take an argument and return the function that registers a test:
 * `it.effect.skipIf(condition)('name', …)`, `it.effect.each(cases)('name', …)`.
 */
export const TESTER_FACTORIES = ['each', 'runIf', 'skipIf'];

/**
 * Whether a node reads one of the given members of a node that passes `isOwner`.
 */
const isMemberOf = (node: ESTree.Node, names: readonly string[], isOwner: Predicate.Predicate<ESTree.Expression>): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return (
        isOwner(member.object) &&
        Option.exists(memberName(member), (name) => {
          return Array.contains(names, name);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node reads a scoped tester: the top-level `effect` or `live` of `@effect/vitest` (imported under any name,
 * as `import { effect } from '@effect/vitest'`, or read from a namespace import as `Vitest.effect`), `<it>.effect` or
 * `<it>.live` of the `it` of `@effect/vitest` (imported under any name, or read from a namespace import as `Vitest.it`),
 * or `<it>.effect` of the `it` a `layer(…)` block passes its body, as `nodeIt.effect` (that `it` is `MethodsNonLive` and
 * has no `live`).
 */
const isScopedTester = (references: VitestReferences, node: ESTree.Node): boolean => {
  return (
    isReferenceTo(references, node, SCOPED_TESTERS) ||
    isMemberOf(node, SCOPED_TESTERS, (owner) => {
      return isVitestIt(references, owner);
    })
  );
};

/**
 * Whether a callee registers a scoped Effect test: a scoped tester itself, one of its modifiers (`.skip`, `.only`,
 * `.fails`), or the function one of its factories returns (`.skipIf(c)`, `.runIf(c)`, `.each(cases)`).
 */
const isScopedTestRegistration = (references: VitestReferences, callee: ESTree.Node): boolean => {
  /**
   * Whether a node reads a scoped tester of this file.
   */
  const isTester = (node: ESTree.Node) => {
    return isScopedTester(references, node);
  };

  /**
   * Whether a node reads a modifier of a scoped tester.
   */
  const isModifier = (node: ESTree.Node) => {
    return isMemberOf(node, TESTER_MODIFIERS, isTester);
  };

  /**
   * Whether a node is the function a factory of a scoped tester returns.
   */
  const isFactoryResult = (node: ESTree.Node) => {
    return node.type === 'CallExpression' && isMemberOf(node.callee, TESTER_FACTORIES, isTester);
  };

  return pipe(isTester, Predicate.or(isModifier), Predicate.or(isFactoryResult))(callee);
};

/**
 * Whether a callee registers a scoped property test: `<it>.effect.prop(name, arbitraries, body)`.
 */
const isScopedPropRegistration = (references: VitestReferences, callee: ESTree.Node): boolean => {
  return isMemberOf(callee, ['prop'], (node) => {
    return isScopedTester(references, node);
  });
};

/**
 * Whether a node is a test's name: a string literal or a template.
 */
const isTestName: Predicate.Predicate<ESTree.Node> = pipe(isNodeOfType('Literal'), Predicate.or(isNodeOfType('TemplateLiteral')));

/**
 * The body of a call that registers a scoped Effect test: a scoped tester, or one of its modifiers or factories, called
 * with the test's name and its body, as `it.live('name', () => …)`, `it.effect.each(cases)('name', (c) => …)` or
 * `nodeIt.effect('name', () => …)` of a `layer(…)`, or its `prop` called with the name, the arbitraries and the body,
 * as `it.effect.prop('name', [arbitrary], (values) => …)`; none for any other call.
 */
export const scopedTestBody = (references: VitestReferences, node: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const isNamed = Option.exists(Array.head(node.arguments), isTestName);

  const isProp = isScopedPropRegistration(references, node.callee);

  if ((!isProp && !isScopedTestRegistration(references, node.callee)) || !isNamed) {
    return Option.none();
  }

  return Array.get(node.arguments, isProp ? 2 : 1);
};
