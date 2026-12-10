import { Array, Function, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { describeConcurrency } from '../../shared/lib/vitest-suites.ts';
import { isLayerOpener, passedBooleanOption, passesTrueOption, vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * The reads of what the test console has printed so far.
 */
const CONSOLE_READS = ['TestConsole.errorLines', 'TestConsole.logLines'];

/**
 * The `layer(layer, options)` call that opens a block, when a node is the call that passes the block its name and body
 * (`layer(TestLayer)('files', (it) => …)`).
 */
const openingOf = (references: References, node: ESTree.Node): readonly ESTree.CallExpression[] => {
  if (node.type !== 'CallExpression' || node.callee.type !== 'CallExpression' || !isLayerOpener(references, node.callee.callee)) {
    return [];
  }

  return [node.callee];
};

/**
 * The `layer(layer, options)` calls that open the blocks a node sits in, innermost first.
 */
const enclosingLayerOpenings = (references: References, node: ESTree.Node): readonly ESTree.CallExpression[] => {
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
 * Whether a call opens a named `layer(name, …)` block: anonymous ones (`layer(layer)((it) => …)`) inherit the
 * concurrency of the block or suite around them, whatever options they pass (`@effect/vitest`, `layer` in
 * `src/index.ts`).
 */
const isNamedBlock = (block: ESTree.CallExpression): boolean => {
  return Option.exists(Array.head(block.arguments), (name) => {
    return name.type !== 'ArrowFunctionExpression' && name.type !== 'FunctionExpression';
  });
};

/**
 * The concurrency one enclosing node sets for the tests inside it: a named `layer(…)` block that passes `concurrent`
 * explicitly, `true` or `false`, or a `describe` that sets it; none for any other node.
 */
const concurrencySetBy = (references: References, node: ESTree.Node): Option.Option<boolean> => {
  if (node.type !== 'CallExpression') {
    return Option.none();
  }

  if (node.callee.type === 'CallExpression' && isLayerOpener(references, node.callee.callee) && isNamedBlock(node)) {
    return passedBooleanOption(node.callee.arguments[1], 'concurrent');
  }

  return describeConcurrency(references, node);
};

/**
 * Whether the tests around a node run concurrently: the innermost enclosing named `layer(…)` block or `describe` that
 * sets `concurrent` decides, and tests that none sets run in sequence.
 */
const runsConcurrently = (references: References, node: ESTree.Node): boolean => {
  const set = Array.findFirst(ancestorsBelowProgram(node), (ancestor) => {
    return concurrencySetBy(references, ancestor);
  });

  return Option.contains(set, true);
};

/**
 * The problem of a read in a `layer(…)` block whose tests share one test console: the outermost block it sits in does
 * not build per test. A nested block inherits building per test from that one, but one that passes `buildPerTest`
 * itself still takes the test console from the outer block's shared services, so only the outermost counts. A block
 * whose tests also run concurrently (see `runsConcurrently`) has the one remedy, since `printedBy` needs tests that run
 * in sequence.
 */
const sharedReadProblem = (references: References, node: ESTree.Node): Option.Option<'concurrentConsoleRead' | 'sharedConsoleRead'> => {
  const openings = enclosingLayerOpenings(references, node);

  if (!Array.isReadonlyArrayNonEmpty(openings) || buildsPerTest(Array.lastNonEmpty(openings))) {
    return Option.none();
  }

  return Option.some(runsConcurrently(references, node) ? 'concurrentConsoleRead' : 'sharedConsoleRead');
};

/**
 * Bans reading `TestConsole.logLines` or `TestConsole.errorLines` in a `layer(…)` block whose outermost block does not
 * pass `buildPerTest: true`: the block shares one test console across its tests, so a read also returns what the
 * earlier tests printed. A read in a helper module, or in a constant the block's tests share, is not seen.
 */
export const noSharedConsoleReads = defineRule({
  create: (context) => {
    const references = vitestReferences(context.sourceCode);
    const effect = packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/testing');

    return {
      MemberExpression: (node) => {
        if (!isReferenceTo(effect, node, CONSOLE_READS)) {
          return;
        }

        Option.match(sharedReadProblem(references, node), {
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
      description: 'Disallow reading the test console in a layer(…) block that shares one test console across its tests.',
    },
    messages: {
      concurrentConsoleRead:
        'This `layer(…)` block runs its tests concurrently and shares one test console, so a read returns what the other tests printed, and `printedBy` cannot tell them apart. Pass `{ buildPerTest: true }` to the outermost `layer(…)` block: each test then has a console of its own. The accepted form: `// A test console per case, so each reads only what its own run printed.` above `layer(Services, { buildPerTest: true })(\'name\', (it) => …)`, and in a case `const lines = yield* TestConsole.errorLines;` then `Array.join(Array.map(lines, String), "\\n")` (the lines are `unknown`, so `String` first, which `restrict-template-expressions` asks for; `Array.join` rather than `.join`, as `prefer-pipe` asks).',
      sharedConsoleRead:
        'This `layer(…)` block shares one test console across its tests, so the read also returns what earlier tests printed. Pass `{ buildPerTest: true }` to the outermost `layer(…)` block, or, where its tests run in sequence, read only what one effect printed with `printedBy` from `@microeinhundert/test-kit/features/logs/lib/console-output.ts`. The accepted form: `// A test console per case, so each reads only what its own run printed.` above `layer(Services, { buildPerTest: true })(\'name\', (it) => …)`, and in a case `const lines = yield* TestConsole.errorLines;` then `Array.join(Array.map(lines, String), "\\n")` (the lines are `unknown`, so `String` first, which `restrict-template-expressions` asks for; `Array.join` rather than `.join`, as `prefer-pipe` asks).',
    },
    type: 'problem',
  },
});
