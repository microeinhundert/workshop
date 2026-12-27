import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Ref, type Schema, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, type LintProject, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The file a build writes, which git ignores.
 */
const BUILT = 'out/app.modules';

/**
 * A project that git ignores the given names in, with one linter and the given files.
 */
const ignoringProject = (linter: Schema.Json, ignored: string, files: FileTree = {}) => {
  return lintProject(
    lintConfig({
      linters: [linter],
    }),
    {
      '.gitignore': ignored,
      ...files,
    },
  );
};

/**
 * How many linters run at the stop after the given files are written.
 */
const runsAfter = Effect.fnUntraced(function* (project: LintProject, files: FileTree) {
  const before = yield* lintStop(project);
  yield* writeFiles(project.root, files);
  const after = yield* lintStop(project);

  return after.calls.length - before.calls.length;
});

/**
 * Every folder a stop lists, and every file it reads whole or asks the disk what it is.
 */
const lookedAt = Effect.fnUntraced(function* (project: LintProject) {
  const fileSystem = yield* FileSystem.FileSystem;
  const paths = yield* Ref.make(Array.empty<string>());

  /**
   * Notes a path the stop asks the disk about.
   */
  const record = (path: string) => {
    return Ref.update(paths, Array.append(path));
  };

  const recording = FileSystem.make({
    ...fileSystem,
    readDirectory: (path, options) => {
      return Effect.andThen(record(path), fileSystem.readDirectory(path, options));
    },
    readDirectoryEntries: (path) => {
      return Effect.andThen(record(path), fileSystem.readDirectoryEntries(path));
    },
    readFile: (path) => {
      return Effect.andThen(record(path), fileSystem.readFile(path));
    },
    stat: (path) => {
      return Effect.andThen(record(path), fileSystem.stat(path));
    },
  });

  yield* lintStop(project).pipe(Effect.provideService(FileSystem.FileSystem, recording));

  return yield* Ref.get(paths);
});

layer(SESSION_STATE_LAYER)('what lint-on-stop reads though git does not see it', (it) => {
  it.effect(
    'the clang-tidy preset checks a source again once the compile database above it is written again, which git ignores',
    () => {
      return Effect.gen(function* () {
        const project = yield* ignoringProject(
          {
            preset: 'clang-tidy',
          },
          'compile_commands.json\n',
          {
            '.clang-tidy': "Checks: 'modernize-*'\n",
            'native/compile_commands.json': [],
          },
        );

        yield* writeProgram(project, 'clang-tidy', `#!/bin/sh\necho "$*" >> '${project.log}'\n`);
        yield* writeFiles(project.root, {
          'native/src/app.cpp': 'int one();\n',
        });

        const same = yield* runsAfter(project, {});

        const rewritten = yield* runsAfter(project, {
          'native/compile_commands.json': [
            {
              file: 'src/app.cpp',
            },
          ],
        });

        const added = yield* runsAfter(project, {
          'compile_commands.json': [],
        });

        const beside = yield* runsAfter(project, {
          'web/compile_commands.json': [],
        });

        assert.deepStrictEqual([same, rewritten, added, beside], [0, 1, 1, 0]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter that passed for want of a build runs again once the file it names in rerunOn is built, which git ignores',
    () => {
      return Effect.gen(function* () {
        const project = yield* ignoringProject(
          {
            glob: '**/*.ts',
            rerunOn: BUILT,
            run: ['built-lint'],
          },
          'out/\n',
        );

        yield* writeProgram(
          project,
          'built-lint',
          unindent`
            #!/bin/sh
            echo run >> '${project.log}'
            if [ -e ${BUILT} ]; then echo 'a finding'; exit 1; fi
          `,
        );

        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const unbuilt = yield* lintStop(project);
        const again = yield* lintStop(project);

        yield* writeFiles(project.root, {
          [BUILT]: '{}\n',
        });

        const built = yield* lintStop(project);

        assert.deepStrictEqual([unbuilt.blocked, again.blocked], ['', '']);
        assert.strictEqual(again.calls.length, 1);
        assert.include(built.blocked, 'a finding');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a rerunOn that takes every file looks into no folder git ignores',
    () => {
      return Effect.gen(function* () {
        const project = yield* ignoringProject(
          {
            glob: '**/*.ts',
            rerunOn: '**/*',
            run: ['first', '{files}'],
          },
          'node_modules/\n',
          {
            'node_modules/tool/index.js': 'one\n',
          },
        );

        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const paths = yield* lookedAt(project);

        const ran = yield* runsAfter(project, {
          'node_modules/tool/index.js': 'two\n',
        });

        assert.include(paths, `${project.root}/src/app.ts`);
        assert.deepStrictEqual(Array.filter(paths, String.includes('node_modules')), []);
        assert.strictEqual(ran, 0);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
