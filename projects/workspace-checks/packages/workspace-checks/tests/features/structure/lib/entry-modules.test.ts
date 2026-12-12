import { assert, describe, it } from '@effect/vitest';

import { entryModuleViolations } from '#src/features/structure/lib/entry-modules.ts';
import { PROJECTS_LAYOUT, PROJECTS_NAMING } from '#tests/helpers/projects-layout.ts';

/**
 * The layout and naming rule the entry modules' own names come from.
 */
const SCOPE = {
  layout: PROJECTS_LAYOUT,
  naming: PROJECTS_NAMING,
};

describe('entry modules', () => {
  it('passes a package whose every entry module is named after its export, and leaves out patterns and build output', () => {
    const violations = entryModuleViolations(SCOPE, [
      {
        dependencies: [],
        exports: [
          {
            conditions: ['browser'],
            subpath: '.',
            target: './src/app/kit-browser.ts',
          },
          {
            conditions: ['default'],
            subpath: '.',
            target: './src/app/kit.ts',
          },
          {
            conditions: [],
            subpath: './effect/platform-node',
            target: './src/app/effect-platform-node.ts',
          },
          {
            conditions: [],
            subpath: './workspace-root',
            target: './src/shared/lib/workspace-root.ts',
          },
          {
            conditions: ['types'],
            subpath: './import-meta-env',
            target: './src/app/import-meta-env.d.ts',
          },
          {
            conditions: [],
            subpath: './rule-kit/node-types.ts',
            target: './src/shared/lib/node-types.ts',
          },
          {
            conditions: [],
            subpath: './base.json',
            target: './base.json',
          },
          {
            conditions: ['types'],
            subpath: './styles/tokens.module.css',
            target: './src/shared/ui/tokens.module.css.d.ts',
          },
          {
            conditions: ['default'],
            subpath: './styles/tokens.module.css',
            target: './src/shared/ui/tokens.module.css',
          },
          {
            conditions: [],
            subpath: './cli',
            target: 'src/app/cli.ts',
          },
          {
            conditions: [],
            subpath: './*',
            target: './src/*',
          },
          {
            conditions: ['default'],
            subpath: './effect/cli',
            target: './dist/effect/cli.mjs',
          },
        ],
        folder: 'packages/kit',
        name: '@microeinhundert/kit',
        private: true,
      },
      {
        dependencies: [],
        exports: [
          {
            conditions: [],
            subpath: '.',
            target: './src/app/atlas.ts',
          },
        ],
        folder: 'projects/atlas/packages/atlas',
        name: '@microeinhundert/atlas',
        private: true,
      },
      {
        dependencies: [],
        exports: [
          {
            conditions: [],
            subpath: '.',
            target: './src/app/sites-plugin.ts',
          },
        ],
        folder: 'projects/atlas/packages/sites-plugin',
        name: '@microeinhundert/atlas-sites-plugin',
        private: true,
      },
      {
        dependencies: [],
        exports: [
          {
            conditions: [],
            subpath: '.',
            target: './src/app/unscoped.ts',
          },
        ],
        folder: 'packages/unscoped',
        name: 'unscoped',
        private: true,
      },
    ]);

    assert.deepStrictEqual(violations, []);
  });

  it('reports every entry module of a package that is not named after its export, with the name it should have', () => {
    const violations = entryModuleViolations(SCOPE, [
      {
        dependencies: [],
        exports: [
          {
            conditions: [],
            subpath: '.',
            target: './src/app/rules.ts',
          },
          {
            conditions: ['browser'],
            subpath: './plugin',
            target: './src/app/lint/atlas-plugin.ts',
          },
          {
            conditions: [],
            subpath: './rule-kit/scope.ts',
            target: './src/shared/lib/scopes.ts',
          },
          {
            conditions: ['types'],
            subpath: './assets',
            target: './src/app/atlas-assets.d.ts',
          },
        ],
        folder: 'projects/atlas/packages/lint-rules',
        name: '@microeinhundert/atlas-lint-rules',
        private: true,
      },
    ]);

    assert.deepStrictEqual(violations, [
      {
        fix: 'Name the module lint-rules.ts: the package itself takes the package\'s name without its scope and project, a subpath its own path with "/" as "-", the "browser" condition adds "-browser", and a subpath that names a file takes that file\'s name, its declaration under the "types" condition.',
        message: 'projects/atlas/packages/lint-rules (@microeinhundert/atlas-lint-rules) exports . from ./src/app/rules.ts, a module not named after its export.',
        subject: 'projects/atlas/packages/lint-rules: . -> ./src/app/rules.ts',
      },
      {
        fix: 'Name the module plugin-browser.ts: the package itself takes the package\'s name without its scope and project, a subpath its own path with "/" as "-", the "browser" condition adds "-browser", and a subpath that names a file takes that file\'s name, its declaration under the "types" condition.',
        message: 'projects/atlas/packages/lint-rules (@microeinhundert/atlas-lint-rules) exports ./plugin under the browser condition from ./src/app/lint/atlas-plugin.ts, a module not named after its export.',
        subject: 'projects/atlas/packages/lint-rules: ./plugin -> ./src/app/lint/atlas-plugin.ts',
      },
      {
        fix: 'Name the module scope.ts: the package itself takes the package\'s name without its scope and project, a subpath its own path with "/" as "-", the "browser" condition adds "-browser", and a subpath that names a file takes that file\'s name, its declaration under the "types" condition.',
        message: 'projects/atlas/packages/lint-rules (@microeinhundert/atlas-lint-rules) exports ./rule-kit/scope.ts from ./src/shared/lib/scopes.ts, a module not named after its export.',
        subject: 'projects/atlas/packages/lint-rules: ./rule-kit/scope.ts -> ./src/shared/lib/scopes.ts',
      },
      {
        fix: 'Name the module assets.d.ts: the package itself takes the package\'s name without its scope and project, a subpath its own path with "/" as "-", the "browser" condition adds "-browser", and a subpath that names a file takes that file\'s name, its declaration under the "types" condition.',
        message: 'projects/atlas/packages/lint-rules (@microeinhundert/atlas-lint-rules) exports ./assets from ./src/app/atlas-assets.d.ts, a module not named after its export.',
        subject: 'projects/atlas/packages/lint-rules: ./assets -> ./src/app/atlas-assets.d.ts',
      },
    ]);
  });
});
