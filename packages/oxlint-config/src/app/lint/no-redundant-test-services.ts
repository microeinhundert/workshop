import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { childNodes } from '../../shared/lib/child-nodes.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { constInitializer } from '../../shared/lib/variable-bindings.ts';
import { scopedTestBody, TESTER_FACTORIES, TESTER_MODIFIERS } from '../../shared/lib/vitest-scoped-tests.ts';
import { isLayerOpener, type VitestReferences, vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * The packages the test services, `Effect` and `TestHost` are imported from: `effect`, its `effect/testing` and the
 * `@effect/ui/testing` of Effect UI.
 */
const EFFECT_PACKAGES = ['effect', 'effect/testing', '@effect/ui/testing'];

/**
 * The test services `it.effect` and `layer(…)` of `@effect/vitest` already provide, unless a `layer(…)` block passes
 * `{ excludeTestServices: true }`; a top-level `it.live` provides none.
 */
const PROVIDED_SERVICES = ['TestClock.layer', 'TestConsole.layer'];

/**
 * Whether a node reads `Effect.scoped`.
 */
const isEffectScoped = (effect: References, node: ESTree.Node): boolean => {
  return isReferenceTo(effect, node, ['Effect.scoped']);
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
 * The pipe steps that only reshape the result or the failure of the effect before them, run nothing of their own and
 * open no scope: an `Effect.scoped` before them closes its scope exactly where the test's own scope would.
 */
const VALUE_STEPS = ['Effect.as', 'Effect.asVoid', 'Effect.map', 'Effect.mapError', 'Effect.orDie', 'Effect.withSpan'];

/**
 * Whether a pipe step only reshapes a value: `Effect.asVoid`, or a call of `Effect.map(f)` and its kind.
 */
const isValueStep = (effect: References, step: ESTree.Node): boolean => {
  const callee = Match.value(step).pipe(
    Match.withReturnType<ESTree.Node>(),
    Match.discriminator('type')('CallExpression', (call) => {
      return call.callee;
    }),
    Match.orElse((reference) => {
      return reference;
    }),
  );

  return isReferenceTo(effect, callee, VALUE_STEPS);
};

/**
 * The last `Effect.scoped` step of a pipe when every step after it only reshapes a value.
 */
const trailingScope = (effect: References, steps: readonly ESTree.Node[]): Option.Option<ESTree.Node> => {
  return Option.flatMap(
    Array.findLastIndex(steps, (step) => {
      return isEffectScoped(effect, step);
    }),
    (index) => {
      const isTrailing = Array.every(Array.drop(steps, index + 1), (step) => {
        return isValueStep(effect, step);
      });

      return Option.filter(Array.get(steps, index), Function.constant(isTrailing));
    },
  );
};

/**
 * The `Effect.scoped` that directly wraps a returned expression: called on it (`Effect.scoped(body)`), or a step of its
 * `pipe` followed only by steps that reshape a value (`body.pipe(Effect.scoped)`, `pipe(body, Effect.scoped,
 * Effect.asVoid)`). An `Effect.scoped` followed by a step that runs or provides anything closes its scope before that
 * step runs: before an assertion, or, before an `Effect.provide(layer)`, ahead of the scope the layer is built in, so
 * the body's finalizers run while the layer's services are still open.
 */
const wrappingScopes = (effect: References, node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type === 'CallExpression' && isEffectScoped(effect, node.callee)) {
    return [node.callee];
  }

  if (node.type !== 'CallExpression' || !isPipeCall(node)) {
    return [];
  }

  return Option.toArray(trailingScope(effect, pipedSteps(node)));
};

/**
 * The functions that build an Effect function from a generator and the steps its result is piped through.
 */
const EFFECT_FUNCTIONS = ['Effect.fn', 'Effect.fnUntraced'];

/**
 * Whether a node is a call of `Effect.fn`, `Effect.fnUntraced` or a function like them.
 */
const returnsEffectFunction = (effect: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(effect, node.callee, EFFECT_FUNCTIONS);
};

/**
 * Whether a callee builds an Effect function: `Effect.fn`, `Effect.fnUntraced`, or the function `Effect.fn('name')`
 * returns.
 */
const isEffectFunction = (effect: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(effect, callee, EFFECT_FUNCTIONS) || returnsEffectFunction(effect, callee);
};

/**
 * The `Effect.scoped` that wraps a test body written without a block: the last step piped after the generator of
 * `Effect.fn(function* () { … }, Effect.scoped)`, or the expression an arrow returns, as `() => body.pipe(Effect.scoped)`.
 */
const bodyScopes = (effect: References, body: ESTree.Node): readonly ESTree.Node[] => {
  if (body.type === 'CallExpression' && isEffectFunction(effect, body.callee) && Predicate.isTupleOfAtLeast(body.arguments, 2)) {
    return pipe(
      Array.last(body.arguments),
      Option.filter((step) => {
        return isEffectScoped(effect, step);
      }),
      Option.toArray,
    );
  }

  if (body.type === 'ArrowFunctionExpression' && body.body.type !== 'BlockStatement') {
    return wrappingScopes(effect, body.body);
  }

  return [];
};

/**
 * The `Effect.scoped` that wraps what a `return` of a test body returns, at any depth of its block (inside an `if` or a
 * `try`), but not inside a function nested in the body.
 */
const returnedScopes = (references: VitestReferences, effect: References, node: ESTree.ReturnStatement): readonly ESTree.Node[] => {
  const boundary = enclosingBoundary(node);
  const { parent } = boundary;

  if (Predicate.isNull(node.argument) || parent?.type !== 'CallExpression' || !Option.contains(scopedTestBody(references, parent), boundary)) {
    return [];
  }

  return wrappingScopes(effect, node.argument);
};

/**
 * The test files whose tests run without a runtime, layers or a host: a Scene and a Story.
 */
const HOSTLESS_FILES = ['.scene.test.ts', '.story.test.ts'];

/**
 * Whether a node reads `TestHost.layer`, or holds a node that does.
 */
const containsTestHost = (context: Context, effect: References, node: ESTree.Node): boolean => {
  return (
    isReferenceTo(effect, node, ['TestHost.layer']) ||
    Array.some(childNodes(node, context.sourceCode.visitorKeys), (child) => {
      return containsTestHost(context, effect, child);
    })
  );
};

/**
 * Whether an argument of a `layer(…)` block is, or is bound to, a layer that builds `TestHost.layer(…)`: the call
 * itself, or an identifier whose `const` initializer in this file contains one. A binding imported from another module
 * has no initializer to read here.
 */
const isTestHostArgument = (context: Context, effect: References, argument: ESTree.Argument): boolean => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(Option.flatMap(resolveVariable(context.sourceCode, identifier), constInitializer), (initializer) => {
        return containsTestHost(context, effect, initializer);
      });
    }),
    Match.orElse((other) => {
      return containsTestHost(context, effect, other);
    }),
  );
};

/**
 * Whether a file is a Scene or a Story, whose tests run without a host.
 */
const isHostlessFile = (filename: string): boolean => {
  return Array.some(HOSTLESS_FILES, (suffix) => {
    return pipe(filename, String.endsWith(suffix));
  });
};

/**
 * The layer a `layer(…)` block of a Scene or Story file is given that builds a `TestHost.layer(…)`, which neither
 * needs.
 */
const providedHosts = (context: Context, references: VitestReferences, node: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (!isHostlessFile(context.filename) || !isLayerOpener(references, node.callee)) {
    return [];
  }

  const effect = packageAndGlobalReferences(context.sourceCode, ...EFFECT_PACKAGES);

  return Array.filter(Array.take(node.arguments, 1), (argument) => {
    return isTestHostArgument(context, effect, argument);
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
      return Option.contains(staticKeyName(property), 'excludeTestServices') && isTrueLiteral(property.value);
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
 * The top-level live testers of `@effect/vitest`: its `live` export and `it.live`, under any local name of their import.
 */
const TOP_LEVEL_LIVE_TESTERS = ['it.live', 'live'];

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
 * Whether a callee registers a test of a top-level live tester of `@effect/vitest`, which provides no `TestEnv`: `it.live`
 * or the `live` export itself (also read from a namespace import as `Vitest.live`), one of its modifiers or factories,
 * or its `prop` (the `it` a `layer(…)` block passes its body has no `live`).
 */
const isTopLevelLiveRegistration = (references: VitestReferences, callee: ESTree.Node): boolean => {
  return (
    isReferenceTo(references, callee, TOP_LEVEL_LIVE_TESTERS) ||
    Match.value(callee).pipe(
      Match.discriminator('type')('CallExpression', (call) => {
        return isTopLevelLiveRegistration(references, call.callee);
      }),
      Match.discriminator('type')('MemberExpression', (member) => {
        return isLiveTesterMember(member, (owner) => {
          return isTopLevelLiveRegistration(references, owner);
        });
      }),
      Match.orElse(Function.constFalse),
    )
  );
};

/**
 * Whether a node sits in the arguments of a top-level `it.live` or `live` test, whose body runs without the test clock and the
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
 * Inside a `layer(…, { excludeTestServices: true })` block or a top-level `it.live` or `live` test (which provides no `TestEnv`; the `it`
 * of a `layer(…)` block is `MethodsNonLive` and has no `live`) the test clock and console are not provided, so providing them is allowed.
 */
export const noRedundantTestServices = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);
    const effect = packageAndGlobalReferences(context.sourceCode, ...EFFECT_PACKAGES);

    return {
      CallExpression: (node) => {
        const scopes = Array.flatMap(Option.toArray(scopedTestBody(references, node)), (body) => {
          return bodyScopes(effect, body);
        });

        reportAll(context, 'redundantTestScope', scopes);
        reportAll(context, 'redundantTestHost', providedHosts(context, references, node));
      },
      MemberExpression: (node) => {
        if (!isReferenceTo(effect, node, PROVIDED_SERVICES) || isInExcludingBlock(references, node) || isInTopLevelLiveTest(references, node)) {
          return;
        }

        context.report({
          messageId: 'redundantTestService',
          node,
        });
      },
      ReturnStatement: (node) => {
        reportAll(context, 'redundantTestScope', returnedScopes(references, effect, node));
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
