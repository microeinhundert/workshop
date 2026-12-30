import { join } from 'node:path';

import { noUnlistedPackage } from '#src/app/lint/no-unlisted-package.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The root of the fixture package under `tests/fixtures/`, which lists `effect` in `dependencies`,
 * `@acme/shell-parser`, `@types/mdx` and `@types/acme__tokens` in `devDependencies`,
 * `@acme/watcher` in `optionalDependencies` and `react` in `peerDependencies`.
 */
const ROOT = join(import.meta.dirname, '..', '..', 'fixtures', 'bundled-package');

/**
 * A file of the package at a path relative to its root, with the code it holds.
 */
const file = (path: string, code: string) => {
  return {
    code,
    filename: join(ROOT, path),
  };
};

/**
 * A file that imports a package the manifest does not list, which the rule reports by name.
 */
const unlisted = (path: string, code: string, name = 'lodash') => {
  return {
    ...file(path, code),
    errors: [
      {
        data: {
          name,
        },
        messageId: 'unlisted',
      },
    ],
  };
};

ruleTester.run('house/no-unlisted-package', noUnlistedPackage, {
  invalid: [
    unlisted('src/app/entry.ts', "import { sum } from 'lodash';"),
    unlisted('src/app/entry.ts', "import type { Sum } from 'lodash/sum';"),
    unlisted('src/app/entry.ts', "export { sum } from 'lodash';"),
    unlisted('src/app/entry.ts', "export * from 'lodash';"),
    unlisted('src/app/entry.ts', "const load = () => import('lodash');"),
    unlisted('src/app/entry.ts', "type Sum = import('lodash').Sum;"),
    unlisted('src/app/entry.ts', "import { hue } from '@acme/palette/hue';", '@acme/palette'),
    unlisted('tests/app/entry.test.ts', "import { sum } from 'lodash';"),
    unlisted('vite.config.ts', "import { sum } from 'lodash';"),
  ],
  valid: [
    file('src/app/entry.ts', "import { Effect } from 'effect/Effect';"),
    file('src/app/entry.ts', "import { parseShell } from '@acme/shell-parser';"),
    file('src/app/entry.ts', "import { watch } from '@acme/watcher';"),
    file('src/app/entry.ts', "import { useState } from 'react';"),
    // A package that ships no types is listed by the package that types it.
    file('src/app/entry.ts', "import type { MDXComponents } from 'mdx/types';"),
    file('src/app/entry.ts', "import type { Token } from '@acme/tokens';"),
    file('tests/app/entry.test.ts', "import { entry } from '@acme/bundled-fixture';"),
    file('src/app/entry.ts', "import { readFileSync } from 'node:fs';"),
    file('src/app/entry.ts', "import { value } from './value.ts';"),
    file('src/app/entry.ts', "import { value } from '#src/shared/value.ts';"),
    file('src/app/entry.ts', "import { assets } from 'atlas:assets';"),
    file('src/app/entry.ts', 'const load = () => import(specifier);'),
    file('src/app/entry.ts', 'export const value = 1;'),
    // No package.json above the file: nothing to check against.
    {
      code: "import { sum } from 'lodash';",
      filename: '/no-such-folder/src/app/entry.ts',
    },
  ],
});
