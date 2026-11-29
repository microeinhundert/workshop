import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from '../../shared/lib/child-nodes.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { importedPath } from '../../shared/lib/module-imports.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isQualifiedMember } from '../../shared/lib/qualified-member.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { propertyName } from '../../shared/lib/tagged-values.ts';
import { constInitializer } from '../../shared/lib/variable-bindings.ts';
import { isLayerOpener, isVitestIt, type VitestReferences, vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * The test services `it.effect` and `layer(…)` of `@effect/vitest` already provide, unless a `layer(…)` block passes
 * `{ excludeTestServices: true }`; a top-level `it.live` provides none.
 */
const PROVIDED_SERVICES = ['TestClock.layer', 'TestConsole.layer'];

/**
 * The testers of `@effect/vitest` that run their body in a scope that closes when the run ends: when the test finishes,
 * or after each generated sample for their `.prop`.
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
 * Whether a node reads a scoped tester: `<it>.effect` or `<it>.live` of the `it` of `@effect/vitest` (imported under any
 * name, or read from a namespace import as `Vitest.it`), or `<it>.effect` of the `it` a `layer(…)` block passes its body,
 * as `nodeIt.effect` (that `it` is `MethodsNonLive` and has no `live`).
 */
const isScopedTester = (references: VitestReferences, node: ESTree.Node): boolean => {
  return isMemberOf(node, SCOPED_TESTERS, (owner) => {
    return isVitestIt(references, owner);
  });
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
const scopedTestBody = (references: VitestReferences, node: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const isNamed = Option.exists(Array.head(node.arguments), isTestName);

  const isProp = isScopedPropRegistration(references, node.callee);

  if ((!isProp && !isScopedTestRegistration(references, node.callee)) || !isNamed) {
    return Option.none();
  }

  return Array.get(node.arguments, isProp ? 2 : 1);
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
  return isIdentifierNamed(node.callee, 'pipe');
};

/**
 * Whether a call is the `pipe` method of a value: `value.pipe(…)`.
 */
const isPipeMethodCall = (node: ESTree.CallExpression): boolean => {
  return node.callee.type === 'MemberExpression' && isMemberNamed(node.callee, 'pipe');
};

/**
 * Whether a call pipes a value: `value.pipe(…)` or `pipe(value, …)`.
 */
const isPipeCall = (node: ESTree.CallExpression): boolean => {
  return isPipeMethodCall(node) || isPipeFunctionCall(node);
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
 * The `Effect.scoped` that directly wraps a returned expression: called on it (`Effect.scoped(body)`), or the last step
 * of its `pipe` (`body.pipe(Effect.scoped)`, `pipe(body, Effect.scoped)`). An `Effect.scoped` followed by any other
 * step closes its scope before that step runs: before an assertion, or, before an `Effect.provide(layer)`, ahead of
 * the scope the layer is built in, so the body's finalizers run while the layer's services are still open.
 */
const wrappingScopes = (node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type === 'CallExpression' && isEffectScoped(node.callee)) {
    return [node.callee];
  }

  if (node.type !== 'CallExpression' || !isPipeCall(node)) {
    return [];
  }

  return pipe(pipedSteps(node), Array.last, Option.filter(isEffectScoped), Option.toArray);
};

/**
 * The functions that build an Effect function from a generator and the steps its result is piped through.
 */
const EFFECT_FUNCTIONS = ['Effect.fn', 'Effect.fnUntraced'];

/**
 * Whether a node is a call of `Effect.fn`, `Effect.fnUntraced` or a function like them.
 */
const returnsEffectFunction = (node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isQualifiedMember(node.callee, EFFECT_FUNCTIONS);
};

/**
 * Whether a callee builds an Effect function: `Effect.fn`, `Effect.fnUntraced`, or the function `Effect.fn('name')`
 * returns.
 */
const isEffectFunction = (callee: ESTree.Node): boolean => {
  return isQualifiedMember(callee, EFFECT_FUNCTIONS) || returnsEffectFunction(callee);
};

/**
 * The `Effect.scoped` that wraps a test body written without a block: the last step piped after the generator of
 * `Effect.fn(function* () { … }, Effect.scoped)`, or the expression an arrow returns, as `() => body.pipe(Effect.scoped)`.
 */
const bodyScopes = (body: ESTree.Node): readonly ESTree.Node[] => {
  if (body.type === 'CallExpression' && isEffectFunction(body.callee) && body.arguments.length > 1) {
    return pipe(Array.last(body.arguments), Option.filter(isEffectScoped), Option.toArray);
  }

  if (body.type === 'ArrowFunctionExpression' && body.body.type !== 'BlockStatement') {
    return wrappingScopes(body.body);
  }

  return [];
};

/**
 * The `Effect.scoped` that wraps what a `return` of a test body returns, at any depth of its block (inside an `if` or a
 * `try`), but not inside a function nested in the body.
 */
const returnedScopes = (references: VitestReferences, node: ESTree.ReturnStatement): readonly ESTree.Node[] => {
  const boundary = enclosingBoundary(node);
  const { parent } = boundary;

  if (Predicate.isNull(node.argument) || parent?.type !== 'CallExpression' || !Option.contains(scopedTestBody(references, parent), boundary)) {
    return [];
  }

  return wrappingScopes(node.argument);
};

/**
 * The test files whose tests run without a runtime, layers or a host: a Scene and a Story.
 */
const HOSTLESS_FILES = ['.scene.test.ts', '.story.test.ts'];

/**
 * Whether a node reads `TestHost.layer`, or holds a node that does.
 */
const containsTestHost = (context: Context, node: ESTree.Node): boolean => {
  return (
    isQualifiedMember(node, ['TestHost.layer']) ||
    Array.some(childNodes(node, context.sourceCode.visitorKeys), (child) => {
      return containsTestHost(context, child);
    })
  );
};

/**
 * Whether an argument of a `layer(…)` block is, or is bound to, a layer that builds `TestHost.layer(…)`: the call
 * itself, or an identifier whose `const` initializer in this file contains one. A binding imported from another module
 * has no initializer to read here.
 */
const isTestHostArgument = (context: Context, argument: ESTree.Argument): boolean => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(Option.flatMap(resolveVariable(context.sourceCode, identifier), constInitializer), (initializer) => {
        return containsTestHost(context, initializer);
      });
    }),
    Match.orElse((other) => {
      return containsTestHost(context, other);
    }),
  );
};

/**
 * The layer a `layer(…)` block of a Scene or Story file is given that builds a `TestHost.layer(…)`, which neither
 * needs.
 */
const providedHosts = (context: Context, references: VitestReferences, node: ESTree.CallExpression): readonly ESTree.Node[] => {
  const isHostless = Array.some(HOSTLESS_FILES, (suffix) => {
    return pipe(context.filename, String.endsWith(suffix));
  });

  if (!isHostless || !isLayerOpener(references, node.callee)) {
    return [];
  }

  return Array.filter(Array.take(node.arguments, 1), (argument) => {
    return isTestHostArgument(context, argument);
  });
};

/**
 * Whether a node is the literal `true`.
 */
const isTrueLiteral = (node: ESTree.Node): boolean => {
  return node.type === 'Literal' && node.value === true;
};

/**
 * Whether an object member is `excludeTestServices: true`.
 */
const isExcludeTestServicesProperty = (member: ESTree.ObjectPropertyKind): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.contains(propertyName(property), 'excludeTestServices') && isTrueLiteral(property.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a `layer(layer, options)` call passes `{ excludeTestServices: true }`, which leaves out the test clock and
 * the test console.
 */
const excludesTestServices = (references: VitestReferences, node: ESTree.Node): boolean => {
  if (node.type !== 'CallExpression' || !isLayerOpener(references, node.callee)) {
    return false;
  }

  const options = node.arguments[1];

  return options?.type === 'ObjectExpression' && Array.some(options.properties, isExcludeTestServicesProperty);
};

/**
 * Whether a node is a call of a `layer(…)` block that excludes the test services, as the callee of the call it opens.
 */
const excludesThroughCall = (references: VitestReferences, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && excludesTestServices(references, node.callee);
};

/**
 * Whether a node sits in a `layer(layer, { excludeTestServices: true })` block, in its layer or in the body of the
 * block it opens, where the test clock and the test console are not provided.
 */
const isInExcludingBlock = (references: VitestReferences, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    return excludesTestServices(references, ancestor) || excludesThroughCall(references, ancestor);
  });
};

/**
 * Whether a member read is `it.live` of `@effect/vitest`.
 */
const isItLive = (references: VitestReferences, member: ESTree.MemberExpression): boolean => {
  return Option.contains(memberName(member), 'live') && Option.contains(importedPath(references.imports, member.object), 'it');
};

/**
 * Whether a member read is a modifier, a factory or `prop` of a top-level `it.live` registration.
 */
const isLiveTesterMember = (member: ESTree.MemberExpression, isLiveOwner: Predicate.Predicate<ESTree.Expression>): boolean => {
  const isTesterMember = Option.exists(memberName(member), (name) => {
    return Array.contains([...TESTER_MODIFIERS, ...TESTER_FACTORIES, 'prop'], name);
  });

  return isTesterMember && isLiveOwner(member.object);
};

/**
 * Whether a callee registers a test of the top-level `it.live` of `@effect/vitest`, which provides no `TestEnv`: `it.live`
 * itself, one of its modifiers or factories, or its `prop` (the `it` a `layer(…)` block passes its body has no `live`).
 */
const isTopLevelLiveRegistration = (references: VitestReferences, callee: ESTree.Node): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isTopLevelLiveRegistration(references, call.callee);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return (
        isItLive(references, member) ||
        isLiveTesterMember(member, (owner) => {
          return isTopLevelLiveRegistration(references, owner);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node sits in the arguments of a top-level `it.live` test, whose body runs without the test clock and the
 * test console, so providing them is the way to get them.
 */
const isInTopLevelLiveTest = (references: VitestReferences, node: ESTree.Node): boolean => {
  return Array.some(ancestorsBelowProgram(node), (ancestor) => {
    return ancestor.type === 'CallExpression' && isTopLevelLiveRegistration(references, ancestor.callee);
  });
};

/**
 * Reports each node under one message.
 */
const reportAll = (context: Context, messageId: string, nodes: readonly ESTree.Node[]): void => {
  Array.forEach(nodes, (node) => {
    context.report({
      messageId,
      node,
    });
  });
};

/**
 * Bans what `@effect/vitest` already gives every Effect test: providing the test clock or test console again, which
 * splits what a test writes from what it reads, and wrapping the body of `it.effect`, `it.live` or their `.prop` in
 * `Effect.scoped`, which every one of them already runs in a scope that closes per run (per generated sample for
 * `.prop`). A Scene or Story file also passes no layer built from `TestHost.layer()` to a `layer(…)` block: neither runs a host.
 * Inside a `layer(…, { excludeTestServices: true })` block or a top-level `it.live` test (which provides no `TestEnv`; the `it`
 * of a `layer(…)` block is `MethodsNonLive` and has no `live`) the test clock and console are not provided, so providing them is allowed.
 */
export const noRedundantTestServices = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        reportAll(context, 'redundantTestScope', pipe(scopedTestBody(references, node), Option.toArray, Array.flatMap(bodyScopes)));
        reportAll(context, 'redundantTestHost', providedHosts(context, references, node));
      },
      MemberExpression: (node) => {
        if (!isQualifiedMember(node, PROVIDED_SERVICES) || isInExcludingBlock(references, node) || isInTopLevelLiveTest(references, node)) {
          return;
        }

        context.report({
          messageId: 'redundantTestService',
          node,
        });
      },
      ReturnStatement: (node) => {
        reportAll(context, 'redundantTestScope', returnedScopes(references, node));
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow TestClock.layer and TestConsole.layer, Effect.scoped around a test body, which @effect/vitest already provides, and TestHost.layer in a Scene or Story file.',
    },
    messages: {
      redundantTestHost: 'A Scene or a Story runs without a runtime, layers or a host; drop the layer that builds `TestHost.layer()` from the `layer(…)` block (use `describe`, or keep the block only for the layers its tests read).',
      redundantTestScope: '`it.effect`, `it.live` and their `.prop` already run their body in a scope that closes per run (per generated sample for `.prop`); drop `Effect.scoped`.',
      redundantTestService:
        '`it.effect` and `layer(…)` already provide the test clock and the test console (unless the block passes `{ excludeTestServices: true }`; a top-level `it.live` provides neither); read them with `TestClock.*` and `TestConsole.*` without providing another instance.',
    },
    type: 'problem',
  },
});
