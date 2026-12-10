import { defineRule } from 'vite-plus/lint/plugins';

import { isRead } from '#src/shared/lib/references.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that reports every identifier named `ignore` that reads a value.
 */
const reportsReads = defineRule({
  create: (context) => {
    return {
      Identifier: (node) => {
        if (node.name === 'ignore' && isRead(node)) {
          context.report({
            messageId: 'read',
            node,
          });
        }
      },
      MemberExpression: (node) => {
        if (isRead(node)) {
          context.report({
            messageId: 'read',
            node,
          });
        }
      },
    };
  },
  meta: {
    messages: {
      read: 'Read.',
    },
    type: 'suggestion',
  },
});

ruleTester.run('references isRead', reportsReads, {
  invalid: [
    {
      code: 'effect.pipe(ignore);',
      errors: [{ messageId: 'read' }, { messageId: 'read' }],
      name: 'a member, and an identifier given to a call',
    },
    {
      code: 'ignore();',
      errors: [{ messageId: 'read' }],
      name: 'an identifier that is called',
    },
  ],
  valid: [
    {
      code: 'const ignore = 1;',
      name: 'a declared name',
    },
    {
      code: "import { ignore } from 'effect';",
      name: 'an imported name',
    },
  ],
});
