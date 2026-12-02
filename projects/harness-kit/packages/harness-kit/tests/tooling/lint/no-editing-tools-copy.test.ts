import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { noEditingToolsCopy } from '#tooling/lint/no-editing-tools-copy.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'editingToolsCopy',
};

ruleTester.run('harness-kit/no-editing-tools-copy', noEditingToolsCopy, {
  invalid: [
    {
      code: "const EDIT_TOOLS = ['Edit', 'MultiEdit', 'NotebookEdit', 'Write'];",
      errors: [ERROR],
      name: 'a copy of the whole list',
    },
    {
      code: "const EDIT_TOOLS = ['Edit', 'MultiEdit', 'Write'];",
      errors: [ERROR],
      name: 'a copy that leaves a tool out',
    },
    {
      code: "const tools = ['Bash', 'Write', 'Edit'];",
      errors: [ERROR],
      name: 'two editing tools among other tools',
    },
    {
      code: 'const tools = [`Edit`, `Write`];',
      errors: [ERROR],
      name: 'template literals without substitutions',
    },
  ],
  valid: ["const tools = ['Bash', ...EDITING_TOOLS];", "const tools = ['Bash', 'Write'];", "const tools = ['Write', 'Write'];", "const words = ['Edit', 'Read'];", "const tools = [`${tool}`, 'Edit'];"],
});
