import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { expectedNames, locationViolations } from '#src/features/structure/lib/workspace-locations.ts';

/**
 * A workspace in a folder with a name, no dependency and no export.
 */
const workspace = (folder: string, name: string) => {
  return {
    dependencies: [],
    exports: [],
    folder,
    name,
  };
};

describe('workspace locations', () => {
  it('names a shared workspace after its folder and a project workspace after its project and folder', () => {
    assert.deepStrictEqual(expectedNames('packages/effect-kit'), ['@microeinhundert/effect-kit']);
    assert.deepStrictEqual(expectedNames('projects/atlas/apps/site'), ['@microeinhundert/atlas', '@microeinhundert/atlas-site']);
  });

  it('accepts workspaces that sit in the workspace folders under their names', () => {
    const violations = locationViolations([workspace('apps/docs', '@microeinhundert/docs'), workspace('projects/atlas/apps/site', '@microeinhundert/atlas-site'), workspace('projects/atlas/packages/atlas', '@microeinhundert/atlas')], ['atlas']);

    assert.deepStrictEqual(violations, []);
  });

  it('reports a workspace outside the workspace folders', () => {
    const violations = locationViolations([workspace('tools/release', '@microeinhundert/release')], []);

    assert.deepStrictEqual(
      Array.map(violations, ({ check, subject }) => {
        return [check, subject];
      }),
      [['location', 'tools/release']],
    );
  });

  it('reports a workspace inside another', () => {
    const violations = locationViolations([workspace('packages/kit', '@microeinhundert/kit'), workspace('packages/kit/fixtures', '@microeinhundert/fixtures')], []);

    assert.deepStrictEqual(
      Array.map(violations, ({ check, subject }) => {
        return [check, subject];
      }),
      [
        ['location', 'packages/kit/fixtures'],
        ['nesting', 'packages/kit/fixtures'],
      ],
    );
  });

  it('reports a name that does not follow the folder, saying which names would', () => {
    const violations = locationViolations([workspace('projects/atlas/packages/ui', '@other/ui')], ['atlas']);

    assert.deepStrictEqual(violations, [
      {
        check: 'name',
        message: "projects/atlas/packages/ui is named @other/ui: a workspace there is named @microeinhundert/atlas or @microeinhundert/atlas-ui, and a shared package's name never starts with a project's name",
        subject: 'projects/atlas/packages/ui',
      },
    ]);
  });

  it("reports a shared package whose name starts with a project's", () => {
    const violations = locationViolations([workspace('packages/atlas-ui', '@microeinhundert/atlas-ui'), workspace('packages/atlas', '@microeinhundert/atlas')], ['atlas']);

    assert.deepStrictEqual(
      Array.map(violations, ({ subject }) => {
        return subject;
      }),
      ['packages/atlas-ui', 'packages/atlas'],
    );
  });
});
