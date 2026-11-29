import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';

/**
 * The host layer of Effect UI's tests below the package.
 */
const TEST_HOST_LAYER = 'testing.TestHost.layer';

/**
 * The combinators of `effect` that set a layer beside the app's layers, or hide it beneath them, rather than share it.
 */
const BESIDE: readonly string[] = ['Layer.merge', 'Layer.mergeAll', 'Layer.provide'];

/**
 * Whether a call combines its arguments with one of the combinators that do not share the host.
 */
const combinesBeside = (imports: PackageImports, node: ESTree.Node, host: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return (
        Array.contains(call.arguments, host) &&
        Option.exists(importedPath(imports, call.callee), (path) => {
          return Array.contains(BESIDE, path);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a host layer is piped through the app's layers, which then sit above it: `TestHost.layer().pipe(…)`.
 */
const pipedThrough = (node: ESTree.Node, host: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return member.object === host && isMemberNamed(member, 'pipe');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Requires a test to build `TestHost.layer()` beneath the app's layers with `Layer.provideMerge`, as in
 * `appLayer.pipe(Layer.provideMerge(TestHost.layer()))`, so the tree and the layers share its host: a host merged
 * beside them with `Layer.merge` or `Layer.mergeAll`, provided to them with `Layer.provide` or piped through them is
 * reported.
 */
export const testHostBeneathAppLayers = defineRule({
  create: (context) => {
    const effectUi = packageImports(context.sourceCode.ast, EFFECT_UI);
    const effect = packageImports(context.sourceCode.ast, 'effect');

    return {
      CallExpression: (node) => {
        const { parent } = node;

        if (!Option.contains(importedPath(effectUi, node.callee), TEST_HOST_LAYER) || (!combinesBeside(effect, parent, node) && !pipedThrough(parent, node))) {
          return;
        }

        context.report({
          messageId: 'hostNotBeneath',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Require a test to build Effect UI's `TestHost.layer()` beneath the app's layers with `Layer.provideMerge`.",
    },
    messages: {
      hostNotBeneath: "Build the host beneath the app's layers, `appLayer.pipe(Layer.provideMerge(TestHost.layer()))`, so the tree and the layers share it.",
    },
    type: 'suggestion',
  },
});
