import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import manifest from '#package.json' with { type: 'json' };
import release from '#release.config.ts';
import turbo from '#turbo.json' with { type: 'json' };

/**
 * The workflow that releases the docs, below the repository's root.
 */
const WORKFLOW = '.github/workflows/docs.yml';

/**
 * The text of a file below the repository's root.
 */
const repositoryText = Effect.fnUntraced(function* (relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return yield* fileSystem.readFileString(path.join(root, relative));
});

/**
 * The names of the project folders below `projects/`.
 */
const projectNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return yield* fileSystem.readDirectory(path.join(root, 'projects'));
});

/**
 * The docs' one target: the site the shell assembles.
 */
const site = Option.getOrThrow(Array.head(release.targets));

layer(NodeServices.layer)('The docs release', (it) => {
  it.effect('runs on every push to main and by hand, and never for a pull request', () => {
    return Effect.gen(function* () {
      const workflow = yield* repositoryText(WORKFLOW);

      assert.include(workflow, '\n  push:\n    branches: [main]\n');
      assert.include(workflow, '\n  workflow_dispatch:\n');
      assert.notInclude(workflow, 'pull_request');
      assert.notInclude(workflow, 'paths:');
    });
  });

  it.effect('calls the reusable release workflow with the shell’s release configuration', () => {
    return Effect.gen(function* () {
      const workflow = yield* repositoryText(WORKFLOW);

      assert.include(workflow, '\n      config: apps/docs/release.config.ts\n');
      assert.match(workflow, /\n {4}uses: \.\/\.github\/workflows\/[\w-]+\.yml\n/u);
    });
  });

  it('releases the shell as one Pages site that its dependents feed and that follows the packages they document', () => {
    assert.strictEqual(release.targets.length, 1);
    assert.strictEqual(site.kind, 'pages');
    assert.strictEqual(site.workspace, manifest.name);
    assert.isTrue(site.includeDependents);
    assert.isNotEmpty(site.follows);
  });

  it('builds the shell and its dependents under the base path Pages serves the site at, then assembles them into the folder the release packs', () => {
    assert.strictEqual(site.buildTask, 'site');
    assert.include(manifest.scripts.site, 'DOCS_BASE_PATH="$PAGES_BASE_PATH" turbo run build --filter=...@microeinhundert/docs');
    assert.include(manifest.scripts.site, `DOCS_BASE_PATH="$PAGES_BASE_PATH" node src/app/cli.ts ${site.outputDirectory}`);
    assert.deepStrictEqual(turbo.tasks.site.env, ['PAGES_BASE_PATH']);
  });

  it.effect('names no project of the repository', () => {
    return Effect.gen(function* () {
      const workflow = yield* repositoryText(WORKFLOW);
      const projects = yield* projectNames;

      const named = Array.filter(projects, (project) => {
        return pipe(workflow, String.includes(`projects/${project}`)) || pipe(workflow, String.includes(`${project}-`));
      });

      assert.deepStrictEqual(named, []);
    });
  });
});
