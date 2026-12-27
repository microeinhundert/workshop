import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isPipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The name of a layer by its syntax: `layer`, a name that starts with `layer` and continues in camel case
 * (`layerNoDeps`, `layerTest`, `layerFrom`) or one that ends in `Layer` (`uploadsLayer`).
 */
const LAYER_NAME = /^layer(?:[A-Z]\w*)?$|Layer$/v;

/**
 * The runs that make a call an entry point: `Effect.runPromise`, `Effect.runFork`, `NodeRuntime.runMain` and their kin.
 */
const RUN_NAME = /^run(?:Main|Promise|PromiseExit|Sync|SyncExit|Fork|Callback)?$/v;

/**
 * Whether an expression is a layer by its syntax alone: a name or member that reads as one, a `Layer.*` value or call,
 * or a call of such a name (`uploadsLayer(attempts)`).
 */
const isLayerSyntax = (references: References, node: ESTree.Node): boolean => {
  const expression = unwrapSyntax(node);

  return (
    isReferenceStartingWith(references, expression, 'Layer.') ||
    Match.value(expression).pipe(
      Match.discriminator('type')('Identifier', ({ name }) => {
        return LAYER_NAME.test(name);
      }),
      Match.discriminator('type')('MemberExpression', (member) => {
        return Option.exists(memberName(member), (name) => {
          return LAYER_NAME.test(name);
        });
      }),
      Match.discriminator('type')('CallExpression', (call) => {
        return isLayerSyntax(references, call.callee);
      }),
      Match.orElse(Function.constFalse),
    )
  );
};

/**
 * Whether a call is handed straight to a run (`Effect.runPromise(…)`, `NodeRuntime.runMain(…)`), which makes it the
 * entry point.
 */
const isHandedToRun = (call: ESTree.CallExpression): boolean => {
  const { parent } = call;

  if (parent.type !== 'CallExpression' || parent.callee.type !== 'MemberExpression') {
    return false;
  }

  return Option.exists(memberName(parent.callee), (name) => {
    return RUN_NAME.test(name);
  });
};

/**
 * Whether a call is a step of `value.pipe(…)` or `pipe(value, …)`, where `effecttsgo/strict-effect-provide` already
 * reports it.
 */
const isPipeStep = (references: References, call: ESTree.CallExpression): boolean => {
  const { parent } = call;

  if (parent.type !== 'CallExpression') {
    return false;
  }

  return listContainsNode(parent.arguments, call) && isPipeCall(references, parent);
};

/**
 * The argument of `Effect.provide` that carries the layer: the only one of the data-last form, the second of the
 * data-first form.
 */
const layerArgument = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return Array.last(call.arguments);
};

/**
 * Reports `Effect.provide(layer)` and `Effect.provide(effect, layer)` whose layer is one by its syntax, where
 * `effecttsgo/strict-effect-provide` does not: that rule sees only `x.pipe(Effect.provide(layer))` not handed to a run,
 * and misses the data-last call a helper returns or a constant holds. An entry point hands the provided effect to a run
 * (`Effect.runPromise(Effect.provide(effect, layer))`); below it, a scoped effect builds the layer with `Layer.build`
 * and provides what it built with `Effect.provideContext`.
 */
export const noBareLayerProvide = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, ['Effect.provide']) || node.arguments.length > 2) {
          return;
        }

        if (isHandedToRun(node) || isPipeStep(references, node)) {
          return;
        }

        const provides = Option.exists(layerArgument(node), (layer) => {
          return isLayerSyntax(references, layer);
        });

        if (!provides) {
          return;
        }

        context.report({
          messageId: 'bareLayerProvide',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Effect.provide(layer) outside an entry point; build the layer with Layer.build and provide the context.',
    },
    messages: {
      bareLayerProvide: 'A layer is provided at the entry point, handed to a run. Below it, build the layer with `Layer.build(layer)` in a scoped effect and provide the context with `Effect.provideContext(context)`, or read one port with `Context.get`.',
    },
    type: 'problem',
  },
});
