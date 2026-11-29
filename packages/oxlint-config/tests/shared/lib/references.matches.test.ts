import { Array, Function, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { destructuredPath, isDestructuredReferenceTo, isReferenceStartingWith, isReferenceTo, packageReferences } from '#src/shared/lib/references.ts';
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

/**
 * A rule that reports the path each property of a destructuring pattern binds, against the `effect` package.
 */
const reportsDestructurings = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      Property: (node) => {
        context.report({
          data: {
            path: Option.getOrElse(destructuredPath(references, node), Function.constant('none')),
          },
          messageId: 'path',
          node,
        });
      },
    };
  },
  meta: {
    messages: {
      path: '{{path}}',
    },
    type: 'suggestion',
  },
});

ruleTester.run('references destructuredPath', reportsDestructurings, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const { promise, runSync: run = undefined } = Effect;",
      errors: [
        {
          message: 'Effect.promise',
        },
        {
          message: 'Effect.runSync',
        },
      ],
      name: 'a property and a renamed property with a default',
    },
    {
      code: "import * as effect from 'effect'; const { Effect: { runFork } } = effect;",
      errors: [
        {
          message: 'none',
        },
        {
          message: 'Effect.runFork',
        },
      ],
      name: 'a nested pattern, whose own properties bind',
    },
    {
      code: "import { Effect } from 'other'; const value = { promise: 1 }; const { promise } = Effect;",
      errors: [
        {
          message: 'none',
        },
        {
          message: 'none',
        },
      ],
      name: 'an object literal and a destructuring of an owner that does not resolve',
    },
  ],
  valid: [],
});

/**
 * A rule that reports each property of a destructuring pattern that binds `Effect.runPromise` or `Effect.runSync`.
 */
const reportsDestructuredMatches = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      Property: (node) => {
        if (!isDestructuredReferenceTo(references, node, ['Effect.runPromise', 'Effect.runSync'])) {
          return;
        }

        context.report({
          messageId: 'match',
          node,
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

ruleTester.run('references isDestructuredReferenceTo', reportsDestructuredMatches, {
  invalid: [
    {
      code: "import { Effect as Fx } from 'effect'; const { runPromise, runSync: run, promise } = Fx;",
      errors: [
        {
          messageId: 'match',
        },
        {
          messageId: 'match',
        },
      ],
      name: 'the listed paths of a destructuring of an aliased import',
    },
  ],
  valid: ["import { Effect } from 'effect'; const { promise } = Effect;", "import { Effect } from 'other'; const { runPromise } = Effect;", "import { Effect } from 'effect'; const value = { runPromise: Effect.runPromise };"],
});
