import { Array, Function, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui-components.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';

/**
 * The constructor of a mutable in-memory history: `Router.memoryHistory('/library')`.
 */
const MEMORY_HISTORY = 'Router.memoryHistory';

/**
 * The layer constructors whose argument (a callback, or an Effect such as `Effect.sync(() => …)`) is evaluated once per
 * build of the layer.
 */
const LAYER_BUILDS = ['Layer.effect', 'Layer.effectContext', 'Layer.effectDiscard', 'Layer.fromBuild', 'Layer.fromBuildMemo', 'Layer.suspend', 'Layer.sync', 'Layer.syncContext', 'Layer.unwrap'];

/**
 * Whether a node reads one of the given paths below the package, under any local name of its import.
 */
const readsOneOf = (imports: PackageImports, paths: readonly string[], node: ESTree.Node): boolean => {
  return Option.exists(importedPath(imports, node), (read) => {
    return Array.contains(paths, read);
  });
};

/**
 * Whether a node is a function.
 */
const isFunction = (node: ESTree.Node): boolean => {
  return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression' || node.type === 'FunctionDeclaration';
};

/**
 * Whether a node is a `return` statement.
 */
const isReturn = (node: ESTree.Node): node is ESTree.ReturnStatement => {
  return node.type === 'ReturnStatement';
};

/**
 * The expression a function returns that holds the node, given the nodes between them, if the node sits in it: the
 * argument of a `return` of the function itself, or the body of an arrow without a block.
 */
const returnedExpression = (between: readonly ESTree.Node[], fn: ESTree.Node): Option.Option<ESTree.Node> => {
  const returned = Array.findFirst(between, isReturn);

  if (Option.isSome(returned)) {
    return Option.fromNullishOr(returned.value.argument);
  }

  if (fn.type !== 'ArrowFunctionExpression' || fn.body.type === 'BlockStatement') {
    return Option.none();
  }

  return Option.some(fn.body);
};

/**
 * The diagnostics of a history every build of a layer shares.
 */
type SharedHistoryMessage = 'moduleScope' | 'sharedByBuilds';

/**
 * Why a `Router.memoryHistory()` call is shared by every build of the layer it reaches, if it is: made at module scope,
 * or passed into what a function returns outside the callback of a layer constructor.
 */
const sharedHistory = (effectImports: PackageImports, node: ESTree.Node): Option.Option<SharedHistoryMessage> => {
  const ancestors = ancestorsBelowProgram(node);
  const fnIndex = Array.findFirstIndex(ancestors, isFunction);

  if (Option.isNone(fnIndex)) {
    return Option.some('moduleScope');
  }

  const isInLayerBuild = Array.some(ancestors.slice(fnIndex.value), (ancestor) => {
    return ancestor.type === 'CallExpression' && readsOneOf(effectImports, LAYER_BUILDS, ancestor.callee);
  });

  const isPassedIntoReturn = Option.exists(Array.get(ancestors, fnIndex.value), (fn) => {
    return Option.exists(returnedExpression(ancestors.slice(0, fnIndex.value), fn), (returned) => {
      return returned !== node;
    });
  });

  if (isInLayerBuild || !isPassedIntoReturn) {
    return Option.none();
  }

  return Option.some('sharedByBuilds');
};

/**
 * Reports a `Router.memoryHistory()` call evaluated once for every build of the layer it reaches: one at module scope,
 * or one passed into the value a function returns, as in `(url) => appOn(Router.memoryHistory(url))`, outside the
 * callback of a layer constructor (`Layer.unwrap`, `Layer.suspend`, …). The history is mutable, so every build of such
 * a layer, as `buildPerTest` makes one per test, would share its entries. A call in a layer constructor's callback, a
 * call a function returns as is (a history factory) and a call in a test's body are left alone.
 */
export const noSharedMemoryHistory = defineRule({
  create: (context) => {
    const { ast } = context.sourceCode;
    const uiImports = packageImports(ast, EFFECT_UI);
    const effectImports = packageImports(ast, 'effect');

    return {
      CallExpression: (node) => {
        if (!readsOneOf(uiImports, [MEMORY_HISTORY], node.callee)) {
          return;
        }

        Option.match(sharedHistory(effectImports, node), {
          onNone: Function.constVoid,
          onSome: (messageId) => {
            context.report({
              messageId,
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a `Router.memoryHistory()` that every build of a layer shares, at module scope or passed into a returned layer outside a layer constructor.',
    },
    messages: {
      moduleScope:
        'This history is made once, when the module loads, so every layer and test that reaches it shares its entries. Make it in each build of the layer: pass `url` to `Router.memory`, or call `Router.memoryHistory` inside `Layer.unwrap(Effect.sync(…))` or `Layer.suspend(…)`.',
      sharedByBuilds:
        'This history is made when the layer value is created, so every build of the layer, one per test under `buildPerTest`, shares its entries. Pass `url` to `Router.memory`, or call `Router.memoryHistory` inside `Layer.unwrap(Effect.sync(…))` or `Layer.suspend(…)`.',
    },
    type: 'problem',
  },
});
