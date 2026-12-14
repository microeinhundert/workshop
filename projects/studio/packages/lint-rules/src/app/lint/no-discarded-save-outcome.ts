import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Function, Match, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * A test file: a test saves a record to arrange its case and asserts on what is stored, so the rule leaves it alone.
 */
const TEST_FILE = /(?:^|\/)tests\//v;

/**
 * Whether a node is the generation repository as the Site's use cases name it: `generations`, or `generations` read
 * from an object (`ports.generations`).
 */
const isGenerationRepository = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'generations';
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.contains(memberName(member), 'generations');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is a call of the generation repository's `save`.
 */
const isGenerationSave = (node: ESTree.Node | null | undefined): boolean => {
  if (node?.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') {
    return false;
  }

  return Option.contains(memberName(node.callee), 'save') && isGenerationRepository(node.callee.object);
};

/**
 * Reports a `yield* generations.save(…)` that stands as a statement of its own, so nothing reads what the save did. A
 * save of a generation record answers a `SaveOutcome` (the Site's `save-outcome.ts`): it wrote the record, kept a
 * stored one it may not follow, or found it deleted or missing, and a use case that goes on as if the record were
 * written announces a change that did not happen. Bind the outcome and decide by it, save through `saveLiveRecord`,
 * which fails for a deleted or missing record, or state that every outcome is the same with `Effect.asVoid`. Files
 * under a `tests/` folder are not checked: a test's save arranges its case.
 */
export const noDiscardedSaveOutcome = defineRule({
  create: (context) => {
    if (TEST_FILE.test(pipe(context.filename, String.replaceAll('\\', '/')))) {
      return {};
    }

    return {
      ExpressionStatement: (node) => {
        const { expression } = node;

        if (expression.type === 'YieldExpression' && expression.delegate && isGenerationSave(expression.argument)) {
          context.report({
            messageId: 'discardedOutcome',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a save of a generation record whose outcome nothing reads.',
    },
    messages: {
      discardedOutcome:
        'This save may not have written its record: bind its `SaveOutcome` and announce or clean up only on `Written`, save through `saveLiveRecord` (`src/features/generations/lib/live-records.ts`), which fails for a deleted or missing record, or wrap it in `Effect.asVoid` with a comment that says why every outcome is the same.',
    },
    type: 'problem',
  },
});
