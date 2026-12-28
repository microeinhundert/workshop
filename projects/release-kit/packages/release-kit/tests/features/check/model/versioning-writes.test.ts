import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Option } from 'effect';

import type { FileChange } from '#src/features/check/model/file-change.ts';
import { isVersioningWrite } from '#src/features/check/model/versioning-writes.ts';

/**
 * The workspaces of the repository, by package name.
 */
const WORKSPACES = ['@acme/widgets', '@acme/gadgets'];

/**
 * The gadgets manifest at 2.0.0, depending on widgets' 1.x.
 */
const GADGETS_BEFORE = '{ "dependencies": { "@acme/widgets": "^1.0.0", "effect": "4.2.0" }, "name": "@acme/gadgets", "version": "2.0.0" }\n';

/**
 * The gadgets manifest as a release pull request writes it after widgets' major release: a new version and range.
 */
const GADGETS_VERSIONED = '{ "dependencies": { "@acme/widgets": "^2.0.0", "effect": "4.2.0" }, "name": "@acme/gadgets", "version": "2.0.1" }\n';

/**
 * The gadgets manifest with a new version and a new range of Effect, which no versioning writes.
 */
const GADGETS_EFFECT_MOVED = '{ "dependencies": { "@acme/widgets": "^1.0.0", "effect": "4.3.0" }, "name": "@acme/gadgets", "version": "2.0.1" }\n';

/**
 * The gadgets manifest with a new build script.
 */
const GADGETS_SCRIPTED = '{ "dependencies": { "@acme/widgets": "^1.0.0", "effect": "4.2.0" }, "name": "@acme/gadgets", "scripts": { "build": "vp pack" }, "version": "2.0.0" }\n';

/**
 * The widgets changelog after its first two releases.
 */
const CHANGELOG_BEFORE = unindent`
  # @acme/widgets

  ## 1.1.0

  - Widgets spin.

  ## 1.0.0

  - First release.
`;

/**
 * A change of the given file from one text to another, either absent.
 */
const changeOf = (path: string, before: string | undefined, after: string | undefined): FileChange => {
  return {
    after: Option.fromUndefinedOr(after),
    before: Option.fromUndefinedOr(before),
    path,
  };
};

/**
 * A row of the table: a change and whether versioning wrote it.
 */
interface VersioningRow {
  readonly change: FileChange;
  readonly title: string;
  readonly versioning: boolean;
}

describe('Versioning writes', () => {
  it.each<VersioningRow>([
    {
      change: changeOf('packages/gadgets/package.json', GADGETS_BEFORE, GADGETS_VERSIONED),
      title: 'a manifest whose version and workspace dependency ranges moved',
      versioning: true,
    },
    {
      change: changeOf('packages/gadgets/package.json', GADGETS_BEFORE, GADGETS_EFFECT_MOVED),
      title: 'a manifest whose range of a package outside the repository moved too',
      versioning: false,
    },
    {
      change: changeOf('packages/gadgets/package.json', GADGETS_BEFORE, GADGETS_SCRIPTED),
      title: 'a manifest with a new script',
      versioning: false,
    },
    {
      change: changeOf('packages/gadgets/package.json', undefined, GADGETS_BEFORE),
      title: 'a new manifest',
      versioning: false,
    },
    {
      change: changeOf('packages/gadgets/package.json', GADGETS_BEFORE, '{ "name": '),
      title: 'a manifest that no longer parses',
      versioning: false,
    },
    {
      change: changeOf(
        'packages/widgets/CHANGELOG.md',
        CHANGELOG_BEFORE,
        unindent`
          # @acme/widgets

          ## 1.2.0

          - Widgets roll.

          ## 1.1.0

          - Widgets spin.

          ## 1.0.0

          - First release.
        `,
      ),
      title: 'a changelog with a new version section above the old ones',
      versioning: true,
    },
    {
      change: changeOf(
        'packages/widgets/CHANGELOG.md',
        undefined,
        unindent`
          # @acme/widgets

          ## 1.0.0

          - First release.
        `,
      ),
      title: "a workspace's first changelog",
      versioning: true,
    },
    {
      change: changeOf(
        'packages/widgets/CHANGELOG.md',
        CHANGELOG_BEFORE,
        unindent`
          # @acme/widgets

          ## 1.1.0

          - Widgets spin fast.

          ## 1.0.0

          - First release.
        `,
      ),
      title: 'a changelog whose released entry was edited by hand',
      versioning: false,
    },
    {
      change: changeOf(
        'packages/widgets/CHANGELOG.md',
        CHANGELOG_BEFORE,
        unindent`
          # Widgets

          ## 1.1.0

          - Widgets spin.

          ## 1.0.0

          - First release.
        `,
      ),
      title: 'a changelog whose heading was edited',
      versioning: false,
    },
    {
      change: changeOf('packages/widgets/CHANGELOG.md', CHANGELOG_BEFORE, undefined),
      title: 'a deleted changelog',
      versioning: false,
    },
    {
      change: changeOf('.changeset/brave-cats.md', '---\n"@acme/widgets": minor\n---\n\nWidgets spin.\n', undefined),
      title: 'a consumed changeset',
      versioning: true,
    },
    {
      change: changeOf('packages/widgets/src/index.ts', 'export {};\n', 'export const widget = 1;\n'),
      title: 'a source file',
      versioning: false,
    },
  ])('$title: $versioning', ({ change, versioning }) => {
    assert.strictEqual(isVersioningWrite(change, WORKSPACES), versioning);
  });
});
