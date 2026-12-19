import { join } from 'node:path';

import { declaredDependencies } from '#src/app/lint/declared-dependencies.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The root of this package, whose `package.json` lists `effect` in `dependencies` and `@effect/vitest` in
 * `devDependencies`.
 */
const ROOT = join(import.meta.dirname, '..', '..', '..');

/**
 * The root of the fixture package under `tests/fixtures/`, which publishes only its `dist/` and lists
 * `@acme/shell-parser` in `devDependencies`.
 */
const BUNDLED_ROOT = join(import.meta.dirname, '..', '..', 'fixtures', 'bundled-package');

/**
 * A module of the package at a path relative to its root, with the code it holds.
 */
const module = (path: string, code: string) => {
  return {
    code,
    filename: join(ROOT, path),
  };
};

/**
 * A module of `src/` that imports a package that is only a `devDependency`, which the rule reports by name.
 */
const undeclared = (code: string, name: string) => {
  return {
    ...module('src/app/lint/rule.ts', code),
    errors: [
      {
        data: {
          name,
        },
        messageId: 'undeclared',
      },
    ],
  };
};

/**
 * A module of `src/` that imports its own package by its name, which the rule reports by name.
 */
const ownPackage = (code: string, root = ROOT) => {
  return {
    code,
    errors: [
      {
        data: {
          name: '@microeinhundert/oxlint-config',
        },
        messageId: 'ownPackage',
      },
    ],
    filename: join(root, 'src', 'app', 'lint', 'rule.ts'),
  };
};

ruleTester.run('house/declared-dependencies', declaredDependencies, {
  invalid: [
    ownPackage("import { plugin } from '@microeinhundert/oxlint-config/plugin';"),
    ownPackage("import { plugin } from '@microeinhundert/oxlint-config';"),
    ownPackage("export { plugin } from '@microeinhundert/oxlint-config/plugin';"),
    ownPackage("const load = () => import('@microeinhundert/oxlint-config/plugin');"),
    undeclared("import { assert } from '@effect/vitest';", '@effect/vitest'),
    undeclared("import { type Assertion, assert } from '@effect/vitest';", '@effect/vitest'),
    undeclared("export * from '@effect/vitest/utils';", '@effect/vitest'),
    undeclared("export { assert } from '@effect/vitest';", '@effect/vitest'),
    undeclared("const load = () => import('@effect/vitest');", '@effect/vitest'),
    undeclared("import { assert } from '@effect/vitest/utils';", '@effect/vitest'),
    undeclared("import { left } from 'not-installed';", 'not-installed'),
  ],
  valid: [
    // Types are erased, so importing them needs no runtime dependency.
    module('src/app/lint/rule.ts', "import type { Assertion } from '@effect/vitest';"),
    module('src/app/lint/rule.ts', "import { type Assertion } from '@effect/vitest';"),
    module('src/app/lint/rule.ts', "export type { Assertion } from '@effect/vitest';"),
    module('src/app/lint/rule.ts', "import { Array } from 'effect';"),
    module('src/app/lint/rule.ts', "import { Effect } from 'effect/Effect';"),
    module('src/app/lint/rule.ts', "import { defineRule } from 'vite-plus/lint/plugins';"),
    module('src/app/lint/rule.ts', "import { readFileSync } from 'node:fs';"),
    module('src/app/lint/rule.ts', "import { readFileSync } from 'fs';"),
    module('src/app/lint/rule.ts', "import { join } from 'path/posix';"),
    module('src/app/lint/rule.ts', "import { value } from './value.ts';"),
    module('src/app/lint/rule.ts', "import { value } from '../shared/value.ts';"),
    module('src/app/lint/rule.ts', "import { value } from '#src/shared/value.ts';"),
    module('src/app/lint/rule.ts', "import { assets } from 'atlas:assets';"),
    module('src/app/lint/rule.ts', "import type { Plugin } from '@microeinhundert/oxlint-config/plugin';"),
    // A test may import the package's own entry.
    module('tests/app/lint/rule.test.ts', "import { plugin } from '@microeinhundert/oxlint-config/plugin';"),
    module('src/app/lint/rule.ts', "export { value } from './value.ts';"),
    module('src/app/lint/rule.ts', 'export const value = 1;'),
    module('src/app/lint/rule.ts', 'const load = () => import(specifier);'),
    // Only `src/` is checked: tests, scripts, tooling and configuration files run where the devDependencies are
    // installed.
    module('tests/app/lint/rule.test.ts', "import { assert } from '@effect/vitest';"),
    module('scripts/generate.ts', "import { assert } from '@effect/vitest';"),
    module('vite.config.ts', "import { assert } from '@effect/vitest';"),
    // A package that publishes only its build bundles what its source imports, so a devDependency serves its source.
    {
      code: "import { parseShell } from '@acme/shell-parser';",
      filename: join(BUNDLED_ROOT, 'src', 'app', 'entry.ts'),
    },
    // No package.json above the file: nothing to check against.
    {
      code: "import { assert } from '@effect/vitest';",
      filename: '/no-such-folder/src/app/rule.ts',
    },
  ],
});
