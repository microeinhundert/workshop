import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('lint-on-stop presets', (it) => {
  it.effect(
    'a preset takes the glob and the whenFile an entry gives in place of its own, and keeps its command',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                glob: 'engine/**/*.cpp',
                preset: 'clang-tidy',
                whenFile: 'compile_commands.json',
              },
            ],
          }),
        );

        yield* writeProgram(project, 'clang-tidy', `#!/bin/sh\nprintf '%s\\n' "$*" >> '${project.log}'\n`);
        yield* writeFiles(project.root, {
          'engine/app.cpp': '',
          'vendor/zip.cpp': '',
        });
        const unconfigured = yield* lintStop(project);

        yield* writeFiles(project.root, {
          'compile_commands.json': '[]\n',
        });
        const configured = yield* lintStop(project);

        assert.deepStrictEqual(unconfigured.calls, []);
        assert.deepStrictEqual(configured.calls, ['--quiet --use-color=false --warnings-as-errors=* engine/app.cpp']);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a whenFile of several names has the linter run where the folder holds any one of them, for a preset and a linter written out',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                preset: 'clang-tidy',
                whenFile: ['compile_commands.json', 'compile_flags.txt'],
              },
              {
                glob: '**/*.cpp',
                run: ['first', '{files}'],
                whenFile: ['first.json', 'config/first.json'],
              },
            ],
          }),
        );

        yield* writeProgram(project, 'clang-tidy', `#!/bin/sh\nprintf '%s\\n' "$*" >> '${project.log}'\n`);
        yield* writeFiles(project.root, {
          'app.cpp': '',
        });
        const unconfigured = yield* lintStop(project);

        yield* writeFiles(project.root, {
          'compile_flags.txt': '-Iinclude\n',
          'config/first.json': '{}\n',
        });
        const configured = yield* lintStop(project);

        assert.deepStrictEqual(unconfigured.calls, []);
        assert.deepStrictEqual(configured.calls, ['--quiet --use-color=false --warnings-as-errors=* app.cpp', `first in ${project.root}: [app.cpp]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
