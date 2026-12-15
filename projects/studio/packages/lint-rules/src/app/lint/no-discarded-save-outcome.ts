import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Array, Function, Match, Option, type Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isTestFile } from './test-file.ts';

/**
 * The name of a generation repository variable or property: `generations`, `generation`, or a repository named for the
 * records it stores (`generationRepository`, `recordRepo`).
 */
const REPOSITORY_NAME = /(?:^generations?|[gG]eneration(?:Repos(?:itory)?)?|[rR]ecord(?:Repos(?:itory)?))$/v;

/**
 * Whether a node is a generation repository as the Site's use cases name it: a variable named by `REPOSITORY_NAME`, or
 * such a name read from an object (`ports.generations`).
 */
const isGenerationRepository = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return REPOSITORY_NAME.test(name);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.exists(memberName(member), (name) => {
        return REPOSITORY_NAME.test(name);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an argument of a `pipe` is `Effect.asVoid`, the explicit statement that every outcome is the same.
 */
const isAsVoid = (argument: ESTree.Node): boolean => {
  return argument.type === 'MemberExpression' && Option.contains(memberName(argument), 'asVoid');
};

/**
 * Whether the arguments of a `pipe` end the chain in a way that keeps the outcome: none of them is `Effect.asVoid`.
 */
const keepsOutcome = (steps: readonly ESTree.Node[]): boolean => {
  return !Array.some(steps, isAsVoid);
};

/**
 * Whether a node is the identifier of a given name.
 */
const isNamed = (node: ESTree.Node, name: string): boolean => {
  return node.type === 'Identifier' && node.name === name;
};

/**
 * Whether a callee names a `saveLive*` helper, which saves through the repository and answers the standing record
 * (`saveLiveRecord`, `saveLiveGeneration`).
 */
const isSaveHelper = (callee: ESTree.Node): boolean => {
  return callee.type === 'Identifier' && String.startsWith(callee.name, 'saveLive');
};

/**
 * Whether a call is a `pipe` that keeps the outcome of a discarded save it starts from: `pipe(save, …steps)` or
 * `save.pipe(…steps)`, with no `Effect.asVoid` among the steps.
 */
const isPipedSave = (node: ESTree.CallExpression, isSave: Predicate.Predicate<ESTree.Node | null | undefined>): boolean => {
  const { arguments: args, callee } = node;

  if (isNamed(callee, 'pipe')) {
    return isSave(args[0]) && keepsOutcome(args.slice(1));
  }

  if (callee.type !== 'MemberExpression') {
    return false;
  }

  if (!Option.contains(memberName(callee), 'pipe')) {
    return false;
  }

  return isSave(callee.object) && keepsOutcome(args);
};

/**
 * Whether a call is the repository's `save`.
 */
const isRepositorySave = (node: ESTree.CallExpression): boolean => {
  const { callee } = node;

  if (callee.type !== 'MemberExpression') {
    return false;
  }

  return Option.contains(memberName(callee), 'save') && isGenerationRepository(callee.object);
};

/**
 * Whether a node is an effect whose standing record nothing reads: a call of the repository's `save`, of a `saveLive*`
 * helper, or either of them piped through steps that are not `Effect.asVoid` (`generations.save(record).pipe(…)`,
 * `pipe(generations.save(record), …)`).
 */
const isDiscardedSave = (node: ESTree.Node | null | undefined): boolean => {
  if (node?.type !== 'CallExpression') {
    return false;
  }

  if (isSaveHelper(node.callee)) {
    return true;
  }

  return isRepositorySave(node) || isPipedSave(node, isDiscardedSave);
};

/**
 * Reports a `yield*` that stands as a statement of its own over a save, so nothing reads what the save did: a
 * `generations.save(…)` (any repository variable `REPOSITORY_NAME` matches), a `saveLive*` helper, and either one
 * piped on with `.pipe(…)` or `pipe(…)` unless a step is `Effect.asVoid`. A
 * save of a generation record answers a `SaveOutcome` (the Site's `save-outcome.ts`): it wrote the record, kept a
 * stored one it may not follow, or found it deleted or missing, and a use case that goes on as if the record were
 * written announces a change that did not happen. Bind the outcome and decide by it, save through `saveLiveRecord`,
 * which fails for a deleted or missing record, or state that every outcome is the same with `Effect.asVoid`. Files
 * under a `tests/` folder are not checked: a test's save arranges its case.
 */
export const noDiscardedSaveOutcome = defineRule({
  create: (context) => {
    if (isTestFile(context.filename)) {
      return {};
    }

    return {
      ExpressionStatement: (node) => {
        const { expression } = node;

        if (expression.type === 'YieldExpression' && expression.delegate && isDiscardedSave(expression.argument)) {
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
