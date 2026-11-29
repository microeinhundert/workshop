import { Function, Match, Option, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';
import { isSuiteCallee } from '../../shared/lib/vitest-suites.ts';
import { type VitestReferences, vitestReferences } from '../../shared/lib/vitest-testers.ts';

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
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('MemberExpression', (callee) => {
      return isMemberNamed(callee, 'pipe');
    }),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'pipe';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a reference to a function runs it: as the callee of a call, or as a step of a `pipe`, rather than handed on
 * to compose (`flow(read, Effect.runPromise)`).
 */
const isRunning = (node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.when(
      {
        type: 'CallExpression',
      },
      (parent) => {
        return parent.callee === node || isPipeCall(parent);
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a function is the body of a suite (`describe('Drafts', () => { … })`, `layer(TestLayer)('Drafts', …)`), which
 * Vitest calls while it collects the cases, before any of them runs.
 */
const isSuiteBody = (references: VitestReferences, boundary: ESTree.Node): boolean => {
  return Match.value(boundary.parent).pipe(
    Match.when(
      {
        type: 'CallExpression',
      },
      (parent) => {
        return parent.callee !== boundary && isSuiteCallee(references, parent.callee);
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node runs an `Effect.run*` function as the module loads: outside every function, or directly in the body
 * of a suite.
 */
const isLoadTimeRun = (references: VitestReferences, imports: PackageImports, node: ESTree.Node): boolean => {
  if (!Option.exists(importedPath(imports, node), String.startsWith(RUN_PREFIX)) || !isRunning(node)) {
    return false;
  }

  const boundary = enclosingBoundary(node);

  return boundary.type === 'Program' || isSuiteBody(references, boundary);
};

/**
 * Bans `Effect.run*` at the module scope of a test file and directly in the body of a suite, which Vitest runs while it
 * collects the cases: a fixture built as the module loads runs outside every test,
 * so its failure is no test's failure, and with `isolate: false` it runs once for every file that shares the module.
 * A test builds the fixture inside its case (`it.effect`) or provides it as a layer.
 */
export const noModuleScopeRun = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      Identifier: (node) => {
        if (node.parent.type === 'MemberExpression' || node.parent.type === 'ImportSpecifier' || !isLoadTimeRun(references, imports, node)) {
          return;
        }

        context.report({
          messageId: 'moduleScopeRun',
          node,
        });
      },
      MemberExpression: (node) => {
        if (!isLoadTimeRun(references, imports, node)) {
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
      description: 'Disallow `Effect.run*` at the module scope of a test file or directly in a suite body.',
    },
    messages: {
      moduleScopeRun:
        'This runs as the module loads or Vitest collects the suite, outside every test, so its failure fails no test and it runs again for each file that shares the module. Build the value inside the case (`it.effect` and `yield*`) or provide it as a layer.',
    },
    type: 'problem',
  },
});
