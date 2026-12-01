import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { isLayerOpener, passesTrueOption, type VitestReferences, vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * The reads of what the test console has printed so far.
 */
const CONSOLE_READS = ['TestConsole.errorLines', 'TestConsole.logLines'];

/**
 * The `layer(layer, options)` call that opens a block, when a node is the call that passes the block its name and body
 * (`layer(TestLayer)('files', (it) => …)`).
 */
const openingOf = (references: VitestReferences, node: ESTree.Node): readonly ESTree.CallExpression[] => {
  if (node.type !== 'CallExpression' || node.callee.type !== 'CallExpression' || !isLayerOpener(references, node.callee.callee)) {
    return [];
  }

  return [node.callee];
};

/**
 * The `layer(layer, options)` calls that open the blocks a node sits in, innermost first.
 */
const enclosingLayerOpenings = (references: VitestReferences, node: ESTree.Node): readonly ESTree.CallExpression[] => {
  return Array.flatMap(ancestorsBelowProgram(node), (ancestor) => {
    return openingOf(references, ancestor);
  });
};

/**
 * Whether a `layer(layer, options)` call builds its layer anew for every test: its options pass `buildPerTest: true`.
 */
const buildsPerTest = (opening: ESTree.CallExpression): boolean => {
  return passesTrueOption(opening, 'buildPerTest');
};

/**
 * Whether a node sits in a `layer(…)` block whose tests share one test console: the outermost block it sits in does
 * not build per test. A nested block inherits building per test from that one, but one that passes `buildPerTest`
 * itself still takes the test console from the outer block's shared services, so only the outermost counts.
 */
const isInSharedBlock = (references: VitestReferences, node: ESTree.Node): boolean => {
  const openings = enclosingLayerOpenings(references, node);

  return Array.isReadonlyArrayNonEmpty(openings) && !buildsPerTest(Array.lastNonEmpty(openings));
};

/**
 * Bans reading `TestConsole.logLines` or `TestConsole.errorLines` in a `layer(…)` block whose outermost block does not
 * pass `buildPerTest: true`: the block shares one test console across its tests, so a read also returns what the earlier
 * tests printed. A read in a helper module, or in a constant the block's tests share, is not seen.
 */
export const noSharedConsoleReads = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);
    const effect = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/testing');

    return {
      MemberExpression: (node) => {
        if (!isReferenceTo(effect, node, CONSOLE_READS) || !isInSharedBlock(references, node)) {
          return;
        }

        context.report({
          messageId: 'sharedConsoleRead',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow reading the test console in a layer(…) block that shares one test console across its tests.',
    },
    messages: {
      sharedConsoleRead:
        'This `layer(…)` block shares one test console across its tests, so the read also returns what earlier tests printed. Pass `{ buildPerTest: true }` to the block, or read only what one effect printed with `printedBy` from `@studio/test-kit/features/logs/lib/console-output.ts`.',
    },
    type: 'problem',
  },
});
