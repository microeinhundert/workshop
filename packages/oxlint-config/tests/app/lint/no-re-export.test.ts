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
  ],
  valid: ["import { Button } from './button.ts'; export const Buttons = { Button };", 'const Button = 1; export { Button };', 'export const Button = 1;', 'export type ButtonProps = { readonly label: string };'],
});
