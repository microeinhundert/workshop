import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { presetStop } from '#tests/helpers/preset-linting.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The entries of a project of Go and Python.
 */
const GO_AND_PYTHON = [
  {
    preset: 'go-vet',
  },
  {
    preset: 'ruff',
  },
];

layer(SESSION_STATE_LAYER)('lint-on-stop presets', (it) => {
  it.effect(
    'the go-vet preset checks every package once when Go files changed, and the ruff preset lints the changed Python files, corrects none and leaves alone those the project excludes',
    () => {
      return Effect.gen(function* () {
        const { calls, root } = yield* presetStop(GO_AND_PYTHON, {
          changed: {
            'cmd/main.go': '',
            'pkg/deep/one.go': '',
            'README.md': '',
            'tool.py': '',
            'types/tool.pyi': '',
          },
          files: {
            'go.mod': 'module example.com/app\n',
          },
          programs: ['go', 'ruff'],
        });

        assert.deepStrictEqual(calls, [`go in ${root}: [vet] [./...]`, `ruff in ${root}: [check] [--no-fix] [--no-fix-only] [--force-exclude] [tool.py] [types/tool.pyi]`]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the go-vet preset does not run where the folder is no Go module, nor for a change that touches no Go file',
    () => {
      return Effect.gen(function* () {
        const outside = yield* presetStop(GO_AND_PYTHON, {
          changed: {
            'main.go': '',
          },
          programs: ['go', 'ruff'],
        });

        const untouched = yield* presetStop(GO_AND_PYTHON, {
          changed: {
            'README.md': '',
          },
          files: {
            'go.mod': 'module example.com/app\n',
          },
          programs: ['go', 'ruff'],
        });

        assert.deepStrictEqual([outside.blocked, outside.calls], ['', []]);
        assert.deepStrictEqual([untouched.blocked, untouched.calls], ['', []]);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a missing go and a missing ruff block the stop with how to install them',
    () => {
      return Effect.gen(function* () {
        const { blocked, root } = yield* presetStop(GO_AND_PYTHON, {
          changed: {
            'main.go': '',
            'tool.py': '',
          },
          files: {
            'go.mod': 'module example.com/app\n',
          },
        });

        assert.strictEqual(
          blocked,
          unindent`
            go is not on PATH, so the changed files it takes were not linted; install Go.

            ruff is not on PATH, so the changed files it takes were not linted; install Ruff, such as with \`uv tool install ruff\` or \`pipx install ruff\`.
            Fix: Make every linter run in ${root}, then end the turn again, which lints the changed files again.
          `,
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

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
