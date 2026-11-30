import { Array, Function, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { bindingNamedAt } from '#src/shared/lib/scope.ts';

/**
 * A rule that reports each `probe()` call with the kind of the binding `target` has at that call, or `none`.
 */
const reportsBindings = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'probe') {
          return;
        }

        context.report({
          data: {
            kind: Option.match(bindingNamedAt(context.sourceCode, node, 'target'), {
              onNone: Function.constant('none'),
              onSome: ({ defs }) => {
                return Array.match(defs, {
                  onEmpty: Function.constant('global'),
                  onNonEmpty: ([definition]) => {
                    return definition.type;
                  },
                });
              },
            }),
          },
          messageId: 'binding',
          node,
        });
      },
    };
  },
  meta: {
    messages: {
      binding: 'target is {{kind}}',
    },
    type: 'suggestion',
  },
});

/**
 * The diagnostic of one probe, with the kind of the binding found.
 */
const found = (kind: string) => {
  return {
    message: `target is ${kind}`,
  };
};

ruleTester.run('scope', reportsBindings, {
  invalid: [
    {
      code: "import { target } from 'effect'; probe();",
      errors: [found('ImportBinding')],
      name: 'an import binding of the module scope',
    },
    {
      code: 'const target = 1; function inner() { probe(); }',
      errors: [found('Variable')],
      name: 'a binding of an enclosing scope',
    },
    {
      code: 'const target = 1; function inner(target) { probe(); }',
      errors: [found('Parameter')],
      name: 'the nearest binding shadows the outer one',
    },
    {
      code: 'probe();',
      errors: [found('none')],
      name: 'a name nothing binds',
    },
  ],
  valid: [],
});
