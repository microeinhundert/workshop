import { Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';

/**
 * The package whose `Effect.run*` functions run an effect.
 */
const EFFECT = 'effect';

/**
 * The prefix of every function of `Effect` that runs an effect, with or without the caller's services.
 */
const RUN_PREFIX = 'Effect.run';

/**
 * Whether a call pipes its arguments: `value.pipe(…)` or `pipe(value, …)`.
 */
const isPipeCall = (call: ESTree.CallExpression): boolean => {
  const { callee } = call;

  return (callee.type === 'MemberExpression' && isMemberNamed(callee, 'pipe')) || (callee.type === 'Identifier' && callee.name === 'pipe');
};

/**
 * Whether a reference to a function runs it: as the callee of a call, or as a step of a `pipe`, rather than handed on
 * to compose (`flow(read, Effect.runPromise)`).
 */
const isRunning = (node: ESTree.Node): boolean => {
  const { parent } = node;

  return parent?.type === 'CallExpression' && (parent.callee === node || isPipeCall(parent));
};

/**
 * Whether a node runs an `Effect.run*` function outside every function, where it runs as the module loads.
 */
const isModuleScopeRun = (imports: PackageImports, node: ESTree.Node): boolean => {
  return Option.exists(importedPath(imports, node), String.startsWith(RUN_PREFIX)) && isRunning(node) && enclosingBoundary(node).type === 'Program';
};

/**
 * Bans `Effect.run*` at the module scope of a test file: a fixture built as the module loads runs outside every test,
 * so its failure is no test's failure, and with `isolate: false` it runs once for every file that shares the module.
 * A test builds the fixture inside its case (`it.effect`) or provides it as a layer.
 */
export const noModuleScopeRun = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      Identifier: (node) => {
        if (node.parent.type === 'MemberExpression' || node.parent.type === 'ImportSpecifier' || !isModuleScopeRun(imports, node)) {
          return;
        }

        context.report({
          messageId: 'moduleScopeRun',
          node,
        });
      },
      MemberExpression: (node) => {
        if (!isModuleScopeRun(imports, node)) {
          return;
        }

        context.report({
          messageId: 'moduleScopeRun',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `Effect.run*` at the module scope of a test file.',
    },
    messages: {
      moduleScopeRun: 'This runs as the module loads, outside every test, so its failure fails no test and it runs again for each file that shares the module. Build the value inside the case (`it.effect` and `yield*`) or provide it as a layer.',
    },
    type: 'problem',
  },
});
