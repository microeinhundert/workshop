import { Array, Function, Match, Option, pipe, Result } from 'effect';
import { defineRule, type ESTree, type Reference, type SourceCode } from 'vite-plus/lint/plugins';

import { isStableConst } from '../../shared/lib/const-initializers.ts';
import { EFFECT_UI } from '../../shared/lib/effect-ui/component-constructions.ts';
import { isPipeFunction, isPipeMethod } from '../../shared/lib/effect/pipe-calls.ts';
import { containsNode, listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';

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
const combinesBeside = (references: References, node: ESTree.Node, host: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return listContainsNode(call.arguments, host) && isReferenceTo(references, call.callee, BESIDE);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a host layer is piped through the app's layers, which then sit above it: `TestHost.layer().pipe(…)` or
 * `pipe(TestHost.layer(), …)`.
 */
const pipedThrough = (references: References, node: ESTree.Node, host: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return member.object === host && isPipeMethod(member);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return containsNode(Array.head(call.arguments), host) && isPipeFunction(references, call.callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The declarator a host layer is the whole initializer of, binding a plain name: `const host = TestHost.layer()`.
 */
const bindingDeclarator = (host: ESTree.Node): Option.Option<ESTree.VariableDeclarator> => {
  return pipe(
    Option.fromNullishOr(host.parent),
    Option.filter((parent): parent is ESTree.VariableDeclarator => {
      return parent.type === 'VariableDeclarator';
    }),
    Option.filter((declarator) => {
      return declarator.init === host && declarator.id.type === 'Identifier';
    }),
  );
};

/**
 * The node a read of a binding sits in, outside the type assertions and `satisfies` clauses around it; a failure for a
 * reference that is no read.
 */
const requireOutermostWrapper = (reference: Reference): Result.Result<ESTree.Node, void> => {
  return pipe(
    Option.liftPredicate(reference, (read) => {
      return read.isRead();
    }),
    Option.map(({ identifier }) => {
      return outermostTypedWrapper(identifier);
    }),
    Result.fromOption(Function.constVoid),
  );
};

/**
 * The places a host layer is used: the host itself, or each read of the const it is bound to, each outside the type
 * assertions and `satisfies` clauses around it.
 */
const hostUses = (sourceCode: SourceCode, host: ESTree.Node): readonly ESTree.Node[] => {
  const outer = outermostTypedWrapper(host);

  return Option.match(bindingDeclarator(outer), {
    onNone: () => {
      return [outer];
    },
    onSome: (declarator) => {
      return pipe(
        sourceCode.getDeclaredVariables(declarator),
        Array.filter((variable) => {
          return isStableConst(declarator, variable);
        }),
        Array.flatMap((variable) => {
          return variable.references;
        }),
        Array.filterMap(requireOutermostWrapper),
      );
    },
  });
};

/**
 * Whether a use of the host sets it beside the app's layers or pipes it through them.
 */
const isUsedBeside = (references: References, use: ESTree.Node): boolean => {
  return Option.exists(Option.fromNullishOr(use.parent), (parent) => {
    return combinesBeside(references, parent, use) || pipedThrough(references, parent, use);
  });
};

/**
 * Requires a test to build `TestHost.layer()` beneath the app's layers with `Layer.provideMerge`, as in
 * `appLayer.pipe(Layer.provideMerge(TestHost.layer()))`, so the tree and the layers share its host: a host merged
 * beside them with `Layer.merge` or `Layer.mergeAll`, provided to them with `Layer.provide` or piped through them is
 * reported, also through a const it is bound to and inside a type assertion or `satisfies`.
 */
export const testHostBeneathAppLayers = defineRule({
  create: (context) => {
    const effectUi = packageReferences(context.sourceCode, EFFECT_UI);
    const effect = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(effectUi, node.callee, [TEST_HOST_LAYER])) {
          return;
        }

        const besides = Array.filter(hostUses(context.sourceCode, node), (use) => {
          return isUsedBeside(effect, use);
        });

        Array.forEach(besides, (use) => {
          context.report({
            messageId: 'hostNotBeneath',
            node: use,
          });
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
