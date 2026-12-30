import { join } from 'node:path';

import { assert, describe, it } from '@effect/vitest';

import { packageLayout } from '#src/app/lint/package-layout.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The root of this package, which holds a `package.json`.
 */
const ROOT = join(import.meta.dirname, '..', '..', '..');

/**
 * The root of another package, never the directory the tests run from.
 */
const OTHER_ROOT = join(ROOT, '..', 'test-kit');

/**
 * The root of the fixture package under `tests/fixtures/`, whose own modules (`src/shared/lib/boolean-matches.ts`,
 * `scripts/lint-run.ts`) a misfiled test is found beside, so that no case depends on the modules of this package.
 */
const FIXTURE_ROOT = join(ROOT, 'tests', 'fixtures', 'layout-package');

/**
 * The data of a rejected report, which its message interpolates: only what the message names.
 */
type ReportData = { readonly [Key in 'allowed' | 'found' | 'module' | 'name' | 'path']?: string };

/**
 * A rejected module of this package at a path relative to its root, reported with one message.
 */
const rejected = (path: string, messageId: string, data: ReportData) => {
  return {
    code: 'export const value = 1;',
    errors: [
      {
        data,
        messageId,
      },
    ],
    filename: join(ROOT, path),
  };
};

/**
 * A module outside the layout: only its path is named.
 */
const misplaced = (path: string) => {
  return rejected(path, 'misplaced', {
    path,
  });
};

/**
 * A module in no layer of `src/`, named by its path below `src/`.
 */
const wrongLayer = (path: string, below: string) => {
  return rejected(path, 'wrongLayer', {
    allowed: 'shared, features, pages, app',
    path: below,
  });
};

/**
 * A module loose in `shared/` or a slice, named by its path below `src/`.
 */
const looseFile = (path: string, loose: string) => {
  return rejected(path, 'looseFile', {
    allowed: 'model, lib, api, ui, client',
    path: loose,
  });
};

/**
 * A module in a folder that is no segment.
 */
const unknownSegment = (path: string, name: string) => {
  return rejected(path, 'unknownSegment', {
    allowed: 'model, lib, api, ui, client',
    name,
  });
};

/**
 * A module in a folder of `app/` that is no adapter.
 */
const unknownAdapter = (path: string, name: string) => {
  return rejected(path, 'unknownAdapter', {
    allowed: 'cli, http, lint, mcp, rpc, ui, views, vite, lib',
    name,
  });
};

/**
 * A module nested deeper than one folder below its segment, adapter,
 * `scripts/` or `tooling/`, named by its path below that folder.
 */
const tooDeep = (path: string, below: string) => {
  return rejected(path, 'tooDeep', {
    path: below,
  });
};

/**
 * A test file whose mirrored module, named by its path relative to the package, does not exist.
 */
const unmirrored = (path: string, source: string) => {
  return rejected(path, 'unmirrored', {
    allowed: source,
    path,
  });
};

/**
 * What the message of a misfiled test names: the module it is named after,
 * the test paths that follow from it and the module the layout expects.
 */
interface Misfiled {
  readonly found: string;
  readonly module: string;
  readonly source: string;
}

/**
 * A test file whose module exists at another path: the message names that module and the path the test belongs at.
 */
const misfiled = (path: string, { found, module, source }: Misfiled) => {
  return {
    ...rejected(path, 'misfiled', {
      allowed: source,
      found,
      module,
      path,
    }),
    filename: join(FIXTURE_ROOT, path),
  };
};

/**
 * A module with a folder or file name that is not kebab-case.
 */
const notKebabCase = (path: string, name: string) => {
  return rejected(path, 'notKebabCase', {
    name,
  });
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

ruleTester.run('house/package-layout', packageLayout, {
  invalid: [
    // Outside the code folders.
    misplaced('helpers/format.ts'),
    misplaced('helper.ts'),
    misplaced('vite.config.helpers.ts'),
    misplaced('lib/deep/nested/module.ts'),
    misplaced('script.mts'),
    misplaced('helpers/view.tsx'),
    {
      ...misplaced('helpers/format.ts'),
      filename: join(OTHER_ROOT, 'helpers/format.ts'),
    },
    // Wrong layer.
    wrongLayer('src/view.tsx', 'view.tsx'),
    wrongLayer('src/rules/rule.ts', 'rules/rule.ts'),
    wrongLayer('src/primitives/button/button.ts', 'primitives/button/button.ts'),
    // Loose file in shared/ or a slice.
    looseFile('src/shared/format.ts', 'shared/format.ts'),
    looseFile('src/features/format.ts', 'features/format.ts'),
    looseFile('src/features/spacing/format.ts', 'features/spacing/format.ts'),
    // Unknown segment.
    unknownSegment('src/shared/helpers/format.ts', 'helpers'),
    unknownSegment('src/features/spacing/rules/format.ts', 'rules'),
    // Unknown adapter.
    unknownAdapter('src/app/commands/run.ts', 'commands'),
    unknownAdapter('src/app/rules/rule.ts', 'rules'),
    // Too deep.
    tooDeep('src/shared/lib/a/b/format.ts', 'a/b/format.ts'),
    tooDeep('src/features/spacing/lib/a/b/format.ts', 'a/b/format.ts'),
    tooDeep('src/app/lint/a/b/rule.ts', 'a/b/rule.ts'),
    tooDeep('scripts/a/b/generate.ts', 'a/b/generate.ts'),
    tooDeep('tooling/lint/deep/plugin.ts', 'lint/deep/plugin.ts'),
    // A test file that mirrors no module.
    unmirrored('tests/app/lint/ghost.test.ts', 'src/app/lint/ghost.ts'),
    unmirrored('tests/app/lint/ghost.aspect.test.ts', 'src/app/lint/ghost.ts'),
    unmirrored('tests/tooling/lint/ghost.test.ts', 'tooling/lint/ghost.ts'),
    unmirrored('tests/scripts/ghost.test.ts', 'scripts/ghost.ts'),
    misfiled('tests/shared/model/boolean-matches.test.ts', {
      found: 'tests/shared/lib/boolean-matches.test.ts',
      module: 'src/shared/lib/boolean-matches.ts',
      source: 'src/shared/model/boolean-matches.ts',
    }),
    misfiled('tests/app/lint/boolean-matches.aspect.test.ts', {
      found: 'tests/shared/lib/boolean-matches.aspect.test.ts',
      module: 'src/shared/lib/boolean-matches.ts',
      source: 'src/app/lint/boolean-matches.ts',
    }),
    misfiled('tests/lint-run.test.ts', {
      found: 'tests/scripts/lint-run.test.ts',
      module: 'scripts/lint-run.ts',
      source: 'src/lint-run.ts',
    }),
    {
      ...unmirrored('tests/shared/lib/effect/effect-helper-names.test.ts', 'src/shared/lib/effect/effect-helper-names.ts'),
      filename: join(OTHER_ROOT, 'tests/shared/lib/effect/effect-helper-names.test.ts'),
    },
    // Not kebab-case.
    notKebabCase('src/shared/lib/formatDate.ts', 'formatDate.ts'),
    notKebabCase('src/shared/lib/Format.ts', 'Format.ts'),
    notKebabCase('src/shared/lib/format_date.ts', 'format_date.ts'),
    notKebabCase('src/shared/ui/Button/button.ts', 'Button'),
    notKebabCase('src/app/Worker.ts', 'Worker.ts'),
    notKebabCase('src/features/user_profile/model/user.ts', 'user_profile'),
    notKebabCase('scripts/generateHelpers.ts', 'generateHelpers.ts'),
    notKebabCase('tooling/Lint/plugin.ts', 'Lint'),
    notKebabCase('src/pages/any/deep/Folder/anything.ts', 'Folder'),
    notKebabCase('src/pages/docs/getting-started/Page.ts', 'Page.ts'),
    notKebabCase('tests/helpers/Any_Name.ts', 'Any_Name.ts'),
    notKebabCase('tests/app/lint/packageLayout.test.ts', 'packageLayout.test.ts'),
  ],
  valid: [
    accepted('src/app/worker.ts'),
    accepted('src/app/lint/rule.ts'),
    accepted('src/app/lint/rule-name.ts'),
    accepted('src/app/http/routes/user-routes.ts'),
    accepted('src/app/cli/run.ts'),
    accepted('src/app/mcp/server.ts'),
    accepted('src/app/rpc/server.ts'),
    accepted('src/app/ui/shell.tsx'),
    accepted('src/app/views/page-view.ts'),
    accepted('src/app/vite/plugin.ts'),
    accepted('src/app/lib/composition.ts'),
    // The structure of pages/ is placed by house/page-placement; this rule checks only its names.
    accepted('src/pages/docs/getting-started/page.tsx'),
    accepted('src/pages/any/deep/folder/anything.tsx'),
    accepted('src/features/spacing/lib/blank-lines.ts'),
    accepted('src/features/user-profile/model/user.ts'),
    accepted('src/features/user-profile/api/storage/user-store.ts'),
    accepted('src/features/user-profile/client/queries.ts'),
    accepted('src/features/user-profile/ui/user-card/user-card.tsx'),
    accepted('src/shared/model/rpc/contract.ts'),
    accepted('src/shared/lib/format-date.ts'),
    accepted('src/shared/api/migrations/0001-init.ts'),
    accepted('src/shared/ui/button/button.module.css.d.ts'),
    accepted('src/shared/client/rpc/client.ts'),
    accepted('src/shared/lib/format-date.test.ts'),
    accepted('src/shared/lib/v2-parser.ts'),
    // tests/ mirrors the source: a test file names an existing module, and its aspect suites sit beside it.
    accepted('tests/app/lint/package-layout.test.ts'),
    accepted('tests/app/lint/package-layout.aspect.test.ts'),
    accepted('tests/shared/lib/effect/effect-helper-names.test.ts'),
    accepted('tests/shared/lib/temporary-files.test.ts', OTHER_ROOT),
    // `tests/files/` holds the tests of files that are no module (a stylesheet, a document): no module to mirror.
    accepted('tests/files/no-such-module.test.ts'),
    accepted('tests/files/deep/no-such-module.aspect.test.ts'),
    // Only a `<module>.test.ts` is checked: helpers and other files have no source counterpart.
    accepted('tests/helpers/any-name.ts'),
    accepted('tests/anything/deep/er/than/one/module.ts'),
    accepted('scripts/generate.ts'),
    accepted('scripts/generate/helpers.ts'),
    accepted('tooling/plugin.ts'),
    accepted('tooling/lint/plugin.ts'),
    accepted('vite.config.ts'),
    accepted('vitest.config.ts'),
    accepted('src/app/worker.ts', OTHER_ROOT),
    accepted('src/features/deep/lib/a/module.ts', OTHER_ROOT),
    // Not TypeScript.
    accepted('helpers/format.json'),
    accepted('helpers/format.js'),
    accepted('src/rules/Rule.css'),
    // No package.json above the file: nothing to check against.
    {
      code: 'export const value = 1;',
      filename: '/no-such-folder/helpers/format.ts',
    },
  ],
});

describe('house/package-layout unmirrored message', () => {
  it('names tests/files/ as the place for a test of files, configuration or another subject that is no module', () => {
    assert.include(messageOf(packageLayout, 'unmirrored'), 'test of files, configuration or any other subject that is no module (a stylesheet, a manifest, a document) goes in `tests/files/`');
  });

  it('names the model aspect as the name of a test of a TLA+ model', () => {
    assert.include(messageOf(packageLayout, 'unmirrored'), '`<module>.model-checks.test.ts`');
  });
});
