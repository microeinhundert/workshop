import { join } from 'node:path';

import { noReExport } from '#src/app/lint/no-re-export.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'reExport',
};

/**
 * The root of the fixture package under `tests/fixtures/`, whose `exports` map points at three modules of `src/app/`,
 * the build of a fourth in `dist/` and one module of `src/shared/lib/`.
 */
const ENTRY_ROOT = join(import.meta.dirname, '..', '..', 'fixtures', 'entry-package');

/**
 * A module of the fixture package at a path relative to its root, with the code it holds.
 */
const entryModule = (path: string) => {
  return {
    code: "export { Button } from './button.ts';",
    filename: join(ENTRY_ROOT, path),
  };
};

ruleTester.run('house/no-re-export', noReExport, {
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
    {
      ...entryModule('src/app/other.ts'),
      errors: [ERROR],
      name: 'a module of src/app/ that no exports entry points at',
    },
    {
      ...entryModule('src/shared/lib/helpers.ts'),
      errors: [ERROR],
      name: 'an exported module outside src/app/',
    },
  ],
  valid: [
    {
      ...entryModule('src/app/entry.ts'),
      name: 'the default entry of the package',
    },
    {
      ...entryModule('src/app/entry-browser.ts'),
      name: 'the browser entry of the package',
    },
    {
      ...entryModule('src/app/built.ts'),
      name: 'the source of a built entry the exports map points at in dist/',
    },
    {
      ...entryModule('src/app/built-sub.ts'),
      name: 'the source of a built subpath entry, whose folder is a dash in its name',
    },
    {
      ...entryModule('src/app/entry-testing.ts'),
      name: 'a subpath entry written as a string',
    },
    {
      ...entryModule('tests/helpers/entry-helpers.ts'),
      name: 'a module of tests/helpers/ the exports map points at, in a package whose imports map holds conditions',
    },
    "import { Button } from './button.ts'; export const Buttons = { Button };",
    'const Button = 1; export { Button };',
    'export const Button = 1;',
    'export type ButtonProps = { readonly label: string };',
    'const Button = 1; export default Button;',
    'export default function Button() { return 1; }',
    "import { Button } from './button.ts'; export default { Button };",
  ],
});
