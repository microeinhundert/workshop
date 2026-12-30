import { Array, MutableRef, pipe } from 'effect';
import { defineRule, type SourceCode } from 'vite-plus/lint/plugins';

import { packageReferences, referencePath, type References, typeReferences } from '#src/shared/lib/references.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * How many rules ask for the path of one node.
 */
const RULES = 20;

/**
 * A rule that asks for the path of the first argument of each `probe(…)` as {@link RULES} rules would, each with
 * references of its own, and reports how many scopes were looked up for all of them, with the path they read.
 */
const lookupsOf = (referencesOf: (sourceCode: SourceCode) => References) => {
  return defineRule({
    create: (context) => {
      const asked = MutableRef.make(0);
      const { sourceCode } = context;

      const counting = {
        ...sourceCode,
        getScope: (node: Parameters<typeof sourceCode.getScope>[0]) => {
          MutableRef.increment(asked);

          return sourceCode.getScope(node);
        },
      };

      return {
        CallExpression: (node) => {
          Array.forEach(Array.take(node.arguments, 1), (argument) => {
            const paths = Array.makeBy(RULES, () => {
              return referencePath(referencesOf(counting), argument);
            });

            const read = pipe(paths, Array.getSomes, Array.dedupe, Array.join(', '));

            context.report({
              message: `${read}: ${MutableRef.get(asked)}`,
              node: argument,
            });
          });
        },
      };
    },
  });
};

ruleTester.run(
  'the scopes many rules look up for one path',
  lookupsOf((sourceCode) => {
    return packageReferences(sourceCode, 'effect');
  }),
  {
    invalid: [
      {
        code: "import { Effect } from 'effect'; probe(Effect.promise);",
        errors: [
          {
            message: 'Effect.promise: 1',
          },
        ],
        name: 'a member, whose owner is looked up once for all of them',
      },
    ],
    valid: [],
  },
);

ruleTester.run(
  'the scopes many rules look up for one path of a type',
  lookupsOf((sourceCode) => {
    return typeReferences(packageReferences(sourceCode, 'effect'));
  }),
  {
    invalid: [
      {
        code: "import type { Effect } from 'effect'; probe(Effect.promise);",
        errors: [
          {
            message: 'Effect.promise: 1',
          },
        ],
        name: 'a type-only import',
      },
    ],
    valid: [],
  },
);
