import { noReExport } from '#src/app/lint/no-re-export.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'reExport',
};

ruleTester.run('studio/no-re-export', noReExport, {
  invalid: [
    {
      code: "export * from './button.ts';",
      errors: [ERROR],
    },
    {
      code: "export * as Button from './button.ts';",
      errors: [ERROR],
    },
    {
      code: "export { Button } from './button.ts';",
      errors: [ERROR],
    },
    {
      code: "export type { ButtonProps } from './button.ts';",
      errors: [ERROR],
    },
    {
      code: "import { Button } from './button.ts'; export { Button };",
      errors: [ERROR],
    },
    {
      code: "import { Button } from './button.ts'; export { Button as Primary };",
      errors: [ERROR],
    },
    {
      code: "import * as Buttons from './button.ts'; const label = 1; export { Buttons, label };",
      errors: [ERROR],
    },
    {
      code: "import { Button } from './button.ts'; export default Button;",
      errors: [ERROR],
    },
    {
      code: "import Button from './button.ts'; export default (Button satisfies unknown);",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Button } from './button.ts'; export const Buttons = { Button };",
    'const Button = 1; export { Button };',
    'export const Button = 1;',
    'export type ButtonProps = { readonly label: string };',
    'const Button = 1; export default Button;',
    'export default function Button() { return 1; }',
    "import { Button } from './button.ts'; export default { Button };",
  ],
});
