import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Path, Result, Schema, String } from 'effect';

import { runChecks } from '#src/features/check/lib/check-run.ts';
import type { CheckContext } from '#src/features/check/model/check.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * The subjects a Check reports to show what the check context holds: each text file, project, untracked path
 * and workspace, after the part it belongs to.
 */
const contextSubjects = (context: CheckContext) => {
  return [
    ...Array.map(context.files, (file) => {
      return `file ${file.path}`;
    }),
    ...Array.map(context.projects, (project) => {
      return `project ${project}`;
    }),
    ...Array.map(context.untrackedPaths, (untracked) => {
      return `untracked ${untracked}`;
    }),
    ...Array.map(context.workspaces, (workspace) => {
      return `workspace ${workspace.folder} ${workspace.name}`;
    }),
  ];
};

/**
 * A constructor whose Check reports what the check context holds, so a test reads the context through what a run
 * returns.
 */
const CONTEXT_LISTING = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          Array.map(contextSubjects(context), (subject) => {
            return {
              fix: 'None.',
              message: subject,
              subject,
            };
          }),
        );
      },
    };
  },
  name: 'context-listing',
  options: Schema.Struct({}),
});

layer(NodeServices.layer)('Check context', (it) => {
  it.effect('holds the workspaces, the projects, the untracked paths and the text files without binaries, symbolic links, configuration files or the baseline', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository(
        {
          'central.config.json': {
            checks: [],
          },
          'image.png': 'PNG\u0000\u0001',
          'package.json': {
            name: 'root',
            workspaces: ['packages/*', 'projects/*/packages/*'],
          },
          'packages/kit/package.json': {
            name: '@acme/kit',
          },
          'projects/atlas/packages/ui/package.json': {
            name: '@acme/atlas-ui',
          },
          'README.md': '# Root\n',
          'records/baseline.json': {},
          'workspace-checks.config.json': {
            baseline: 'records/baseline.json',
            checks: [
              {
                id: 'context',
                use: 'context-listing',
              },
            ],
            extend: './central.config.json',
          },
        },
        {
          links: {
            'docs/readme-link.md': '../README.md',
          },
          untracked: {
            'notes.md': 'draft\n',
          },
        },
      );

      const config = yield* loadConfig([CONTEXT_LISTING], path.join(root, 'workspace-checks.config.json'));

      const run = yield* runChecks(config, {
        root,
      });

      assert.deepStrictEqual(
        Array.map(run.violations, (violation) => {
          return violation.subject;
        }),
        [
          'file README.md',
          'file package.json',
          'file packages/kit/package.json',
          'file projects/atlas/packages/ui/package.json',
          'file notes.md',
          'project atlas',
          'untracked notes.md',
          'workspace packages/kit @acme/kit',
          'workspace projects/atlas/packages/ui @acme/atlas-ui',
        ],
      );
    });
  });

  it.effect('reads the untracked text files git does not ignore, but neither an ignored file nor an untracked baseline or configuration file', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository(
        {
          '.gitignore': 'build/\n',
          'package.json': {
            name: 'root',
          },
        },
        {
          untracked: {
            'baseline.json': {},
            'build/out.md': '# Built\n',
            'docs/new-page.md': '# New\n',
            'workspace-checks.config.json': {
              baseline: 'baseline.json',
              checks: [
                {
                  id: 'context',
                  use: 'context-listing',
                },
              ],
            },
          },
        },
      );

      const config = yield* loadConfig([CONTEXT_LISTING], path.join(root, 'workspace-checks.config.json'));

      const run = yield* runChecks(config, {
        root,
      });

      assert.deepStrictEqual(
        Array.filterMap(run.violations, ({ subject }) => {
          return Result.liftPredicate(subject, String.startsWith('file '), Function.constVoid);
        }),
        ['file .gitignore', 'file package.json', 'file docs/new-page.md'],
      );
    });
  });

  it.effect('reads no untracked symbolic link, to a file or to a folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryRepository({
        'docs/guide.md': '# Guide\n',
        'package.json': {
          name: 'root',
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'context',
              use: 'context-listing',
            },
          ],
        },
      });

      yield* fileSystem.symlink('docs/guide.md', path.join(root, 'guide-link.md'));
      yield* fileSystem.symlink('docs', path.join(root, 'docs-link'));

      const config = yield* loadConfig([CONTEXT_LISTING], path.join(root, 'workspace-checks.config.json'));

      const run = yield* runChecks(config, {
        root,
      });

      assert.deepStrictEqual(
        Array.filterMap(run.violations, ({ subject }) => {
          return Result.liftPredicate(subject, String.startsWith('file '), Function.constVoid);
        }),
        ['file docs/guide.md', 'file package.json'],
      );
    });
  });

  it.effect('counts as projects only the folders of the projects folder that hold a tracked file, not a leftover folder of ignored files', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryRepository(
        {
          '.gitignore': 'node_modules/\n',
          'package.json': {
            name: 'root',
            workspaces: ['projects/*/packages/*'],
          },
          'projects/atlas/README.md': '# Atlas\n',
          'projects/README.md': '# Projects\n',
          'workspace-checks.config.json': {
            checks: [
              {
                id: 'context',
                use: 'context-listing',
              },
            ],
          },
        },
        {
          untracked: {
            'projects/leftover/node_modules/kit/index.js': 'export {};\n',
          },
        },
      );

      const config = yield* loadConfig([CONTEXT_LISTING], path.join(root, 'workspace-checks.config.json'));

      const run = yield* runChecks(config, {
        root,
      });

      assert.deepStrictEqual(
        Array.filterMap(run.violations, ({ subject }) => {
          return Result.liftPredicate(subject, String.startsWith('project '), Function.constVoid);
        }),
        ['project atlas'],
      );
    });
  });
});
