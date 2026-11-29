import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The package whose `Effect` module wraps Promises and reads failures as values.
 */
const EFFECT = 'effect';

/**
 * The `Effect` functions that read a failure as a value a test asserts.
 */
const FAILURE_READERS = ['Effect.exit', 'Effect.flip', 'Effect.result'];

/**
 * Whether an expression is a call of the `effect` function at `path`.
 */
const isCallOf = (references: References, node: ESTree.Node | undefined, path: string): node is ESTree.CallExpression => {
  return node?.type === 'CallExpression' && Option.contains(referencePath(references, node.callee), path);
};

/**
 * Whether an expression is one of the failure readers, called or as a `pipe` step.
 */
const isFailureReader = (references: References, node: ESTree.Node): boolean => {
  return Option.exists(referencePath(references, node), (path) => {
    return Array.contains(FAILURE_READERS, path);
  });
};

/**
 * Whether a call reads the failure of an `Effect.promise`: `Effect.exit(Effect.promise(…))`, or
 * `Effect.promise(…).pipe(Effect.exit)`.
 */
const readsPromiseFailure = (references: References, node: ESTree.CallExpression): boolean => {
  const { callee } = node;

  if (callee.type === 'MemberExpression' && isMemberNamed(callee, 'pipe')) {
    return (
      isCallOf(references, callee.object, 'Effect.promise') &&
      Array.some(node.arguments, (argument) => {
        return isFailureReader(references, argument);
      })
    );
  }

  return isFailureReader(references, callee) && isCallOf(references, node.arguments[0], 'Effect.promise');
};

/**
 * Bans reading the failure of an `Effect.promise` in tests: `Effect.promise` turns a rejection into a defect, so
 * `Effect.exit` of it holds a failure for any crash at all, and the test passes whatever went wrong, while
 * `Effect.result` and `Effect.flip` never see the rejection and the test dies. A rejection the test expects goes
 * through `Effect.tryPromise` into a typed failure, which `Effect.flip` hands to the assertions.
 */
export const noExpectedPromiseDefect = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, EFFECT);

    return {
      CallExpression: (node) => {
        if (!readsPromiseFailure(references, node)) {
          return;
        }

        context.report({
          messageId: 'promiseDefect',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow reading the failure of an `Effect.promise` in tests; expect a rejection through `Effect.tryPromise`.',
    },
    messages: {
      promiseDefect:
        '`Effect.promise` turns a rejection into a defect, so `Effect.exit` of it holds a failure for any crash, not only the rejection the test expects, and `Effect.result` and `Effect.flip` never see the rejection, so the test dies. Wrap the Promise in `Effect.tryPromise`, take its failure with `Effect.flip` and assert on it.',
    },
    type: 'problem',
  },
});
