import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Path } from 'effect';

import { projects, repositoryViolations } from '#src/features/structure/api/repository-violations.ts';

/**
 * A repository with one project, a shared package that depends on it and exports a module not named after it, a README
 * that names it and links a missing guide, a vendored skill with a broken link, a binary file and a symbolic link that
 * name it too, and a workspace in no workspace folder.
 */
const FIXTURE = {
  '.agents/skills/grill-me/SKILL.md': '[gone](missing.md)\n',
  'package.json': {
    name: 'repository',
    workspaces: ['apps/*', 'packages/*', 'projects/*/apps/*', 'projects/*/packages/*', 'tools/*'],
  },
  'packages/kit/package.json': {
    dependencies: {
      '@microeinhundert/atlas-ui': '*',
    },
    exports: {
      '.': './src/app/main.ts',
    },
    name: '@microeinhundert/kit',
  },
  'projects/atlas/packages/ui/package.json': {
    name: '@microeinhundert/atlas-ui',
  },
  'projects/atlas/README.md': '# atlas\n',
  'README.md': '# The repository\n\nThe pages come from atlas. See [the guide](docs/guide.md).\n',
  'skills-lock.json': {
    skills: {
      'grill-me': {},
    },
    version: 2,
  },
  'tools/release/package.json': {
    name: '@microeinhundert/release',
  },
};

layer(NodeServices.layer)('repositoryViolations', (it) => {
  it.effect('reads the projects from the folders below projects/, and none when there is no such folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(FIXTURE);
      const empty = yield* temporaryDirectory({});

      const found = yield* projects(root);
      const none = yield* projects(empty);

      assert.deepStrictEqual(found, ['atlas']);
      assert.deepStrictEqual(none, []);
    });
  });

  it.effect('reports what each check finds in the tracked files, leaving binary files and symbolic links out', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory(FIXTURE);

      yield* fileSystem.writeFile(path.join(root, 'logo.bin'), new TextEncoder().encode('atlas\u0000'));
      yield* fileSystem.symlink('projects/atlas/README.md', path.join(root, 'ATLAS.md'));
      yield* git(root, ['init', '--quiet']);
      yield* git(root, ['add', '--all']);

      const violations = yield* repositoryViolations(root);

      assert.deepStrictEqual(
        Array.map(violations, ({ check, subject }) => {
          return `${check}: ${subject}`;
        }),
        [
          'location: tools/release',
          'dependency: packages/kit -> @microeinhundert/atlas-ui',
          'entry-module: packages/kit: . -> ./src/app/main.ts',
          'mention: README.md names atlas',
          'mention: packages/kit/package.json names atlas',
          'broken-link: README.md links docs/guide.md',
          'project-files: projects/atlas/AGENTS.md',
        ],
      );
    });
  });

  it.effect('reports the links of skill folders when there is no skills lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory(FIXTURE);

      yield* fileSystem.remove(path.join(root, 'skills-lock.json'));
      yield* git(root, ['init', '--quiet']);
      yield* git(root, ['add', '--all']);

      const violations = yield* repositoryViolations(root);

      assert.include(
        Array.map(violations, ({ subject }) => {
          return subject;
        }),
        '.agents/skills/grill-me/SKILL.md links missing.md',
      );
    });
  });

  it.effect('fails when the skills lock is not valid JSON', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory(FIXTURE);

      yield* fileSystem.writeFileString(path.join(root, 'skills-lock.json'), '{');
      yield* git(root, ['init', '--quiet']);
      yield* git(root, ['add', '--all']);

      const failure = yield* Effect.flip(repositoryViolations(root));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it.effect('fails when the folder is not a git repository', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(FIXTURE);
      const failure = yield* Effect.flip(repositoryViolations(root));

      assert.strictEqual(failure._tag, 'TrackedFilesUnlisted');
    });
  });
});
