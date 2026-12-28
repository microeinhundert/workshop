import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isDependencyUpdate, mayUpdateDependencies } from '#src/features/check/model/dependency-updates.ts';
import type { FileChange } from '#src/features/check/model/file-change.ts';

/**
 * The folders of the repository's workspaces, its root among them.
 */
const FOLDERS = ['.', 'packages/widgets'];

/**
 * A row of the tables: where the changed file lies.
 */
interface PathRow {
  readonly path: string;
}

/**
 * The file at a path, its dependency raised as a manifest names one.
 */
const manifestAt = (path: string): FileChange => {
  return {
    after: Option.some('{ "dependencies": { "bolts": "3.2.0" } }\n'),
    before: Option.some('{ "dependencies": { "bolts": "3.1.0" } }\n'),
    path,
  };
};

/**
 * The file at a path, its action raised as a workflow names one, under the given name.
 */
const workflowAt = (path: string, name = 'Ship'): FileChange => {
  return {
    after: Option.some(`name: ${name}\non: push\njobs:\n  ship:\n    steps:\n      - uses: acme/upload@v5\n`),
    before: Option.some(`name: ${name}\non: push\njobs:\n  ship:\n    steps:\n      - uses: acme/upload@v4\n`),
    path,
  };
};

describe('Dependency updates', () => {
  it.each<PathRow>([{ path: 'package.json' }, { path: 'packages/widgets/package.json' }])("takes a raised version in a workspace's manifest, $path", ({ path }) => {
    assert.isTrue(mayUpdateDependencies(path, FOLDERS));
    assert.isTrue(isDependencyUpdate(manifestAt(path), FOLDERS));
  });

  it.each<PathRow>([{ path: '.github/workflows/ship.yml' }, { path: 'packages/widgets/workflows/ship.yaml' }])('takes a raised version in a workflow, $path', ({ path }) => {
    assert.isTrue(mayUpdateDependencies(path, FOLDERS));
    assert.isTrue(isDependencyUpdate(workflowAt(path), FOLDERS));
  });

  it.each<PathRow>([{ path: 'packages/widgets/templates/app/package.json' }, { path: 'packages/widgets/bolts.json' }, { path: 'packages/widgets/ship.yml.txt' }])('refuses $path, which is no manifest of a workspace and no workflow', ({ path }) => {
    assert.isFalse(mayUpdateDependencies(path, FOLDERS));
    assert.isFalse(isDependencyUpdate(manifestAt(path), FOLDERS));
    assert.isFalse(isDependencyUpdate(workflowAt(path), FOLDERS));
  });

  it('refuses a file the change adds or deletes', () => {
    const change = manifestAt('package.json');

    const added: FileChange = {
      after: change.after,
      before: Option.none(),
      path: change.path,
    };

    const deleted: FileChange = {
      after: Option.none(),
      before: change.before,
      path: change.path,
    };

    assert.isFalse(isDependencyUpdate(added, FOLDERS));
    assert.isFalse(isDependencyUpdate(deleted, FOLDERS));
  });

  it('refuses a file with bytes that are no text, whose change cannot be told', () => {
    assert.isFalse(isDependencyUpdate(workflowAt('.github/workflows/ship.yml', '\uFFFD'), FOLDERS));
  });

  it('takes the manifest at the root only where the root is a workspace', () => {
    assert.isFalse(mayUpdateDependencies('package.json', ['packages/widgets']));
  });
});
