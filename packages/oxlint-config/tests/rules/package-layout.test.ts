import { join } from 'node:path';

import { ruleTester } from '#src/rule-tester.ts';
import { packageLayout } from '#src/rules/package-layout.ts';

/**
 * The root of this package, which holds a `package.json`.
 */
const ROOT = join(import.meta.dirname, '..', '..');

/**
 * The root of another package, never the directory the tests run from.
 */
const OTHER_ROOT = join(ROOT, '..', 'test-kit');

/**
 * A rejected module of this package at a path relative to its root.
 */
const rejected = (path: string, root = ROOT) => {
  return {
    code: 'export const value = 1;',
    errors: [
      {
        data: {
          path,
        },
        messageId: 'misplaced',
      },
    ],
    filename: join(root, path),
  };
};

/**
 * An accepted module at a path relative to a package root.
 */
const accepted = (path: string, root = ROOT) => {
  return {
    code: 'export const value = 1;',
    filename: join(root, path),
  };
};

ruleTester.run('studio/package-layout', packageLayout, {
  invalid: [rejected('helpers/format.ts'), rejected('helper.ts'), rejected('vite.config.helpers.ts'), rejected('lib/deep/nested/module.ts'), rejected('script.mts'), rejected('helpers/view.tsx'), rejected('helpers/format.ts', OTHER_ROOT)],
  valid: [
    accepted('src/rules/rule.ts'),
    accepted('src/view.tsx'),
    accepted('tests/rules/rule.test.ts'),
    accepted('scripts/generate.ts'),
    accepted('tooling/lint/plugin.ts'),
    accepted('vite.config.ts'),
    accepted('src/deep/er/than/one/module.ts', OTHER_ROOT),
    // The nearest package.json decides: this file is below the package, in its own source folder.
    accepted('src/helpers/format.ts'),
    // Not TypeScript.
    accepted('helpers/format.json'),
    accepted('helpers/format.js'),
    // No package.json above the file: nothing to check against.
    {
      code: 'export const value = 1;',
      filename: '/no-such-folder/helpers/format.ts',
    },
  ],
});
