import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceStartingWith, isReferenceTo, packageReferences } from '#src/shared/lib/references.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that reports a `probe(…)` argument that reads `Effect.promise` or a member of `Layer`.
 */
const reportsMatches = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'probe') {
          return;
        }

        Array.forEach(node.arguments, (argument) => {
          if (isReferenceTo(references, argument, ['Effect.promise']) || isReferenceStartingWith(references, argument, 'Layer.')) {
            context.report({
              messageId: 'match',
              node: argument,
            });
          }
        });
      },
    };
  },
  meta: {
    messages: {
      match: 'Matched.',
    },
    type: 'suggestion',
  },
});

ruleTester.run('references isReferenceTo isReferenceStartingWith', reportsMatches, {
  invalid: [
    {
      code: "import { Effect as Fx, Layer as L } from 'effect'; probe(Fx.promise, L.effect);",
      errors: [
        {
          messageId: 'match',
        },
        {
          messageId: 'match',
        },
      ],
    },
  ],
  valid: ["import { Effect, Layer } from 'effect'; probe(Effect.runSync, Layer);"],
});
