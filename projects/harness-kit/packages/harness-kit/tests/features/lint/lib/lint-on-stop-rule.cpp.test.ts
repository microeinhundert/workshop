import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { TWO_PATHS, TWO_PATHS_ONCE } from '#tests/helpers/clang-tidy-output.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that lints C and C++ where the project says how.
 */
const CPP_CONFIG = lintConfig({
  linters: [
    {
      preset: 'clang-tidy',
    },
  ],
});

/**
 * A project's checks.
 */
const CHECKS: FileTree = {
  '.clang-tidy': "Checks: '-*,modernize-use-nullptr'\n",
};

/**
 * A project of the given files whose `clang-tidy` records its call and reports a header's finding twice, as the real
 * one does for two sources that include it by different paths.
 */
const cppProject = Effect.fnUntraced(function* (files: FileTree) {
  const project = yield* lintProject(CPP_CONFIG, files);

  yield* writeFiles(project.bin, {
    'output.txt': `${TWO_PATHS}\n`,
  });
  yield* writeProgram(
    project,
    'clang-tidy',
    unindent`
      #!/bin/sh
      printf '%s\\n' "$*" >> '${project.log}'
      cat '${project.bin}/output.txt'
      exit 1
    `,
  );

  return project;
});

layer(SESSION_STATE_LAYER)('lint-on-stop for C and C++', (it) => {
  it.effect(
    'the clang-tidy preset blocks the stop on a finding of a changed source, and shows the finding of a header once',
    () => {
      return Effect.gen(function* () {
        const project = yield* cppProject(CHECKS);

        yield* writeFiles(project.root, {
          'include/shared.h': 'inline int *nothing() { return 0; }\n',
          'src/deep/second.cpp': '#include "../../include/shared.h"\n',
          'src/first.cpp': '#include "../include/shared.h"\n',
        });
        const { blocked, calls } = yield* lintStop(project);

        assert.deepStrictEqual(calls, ['--quiet --use-color=false --warnings-as-errors=* src/deep/second.cpp src/first.cpp']);
        assert.strictEqual(
          blocked,
          unindent`
            \`clang-tidy --quiet '--use-color=false' '--warnings-as-errors=*' src/deep/second.cpp src/first.cpp\` failed (exit 1). Fix these issues:

            ${TWO_PATHS_ONCE}

            The output above is shortened. The full output is in ${project.root}/.git/harness-kit/session-1/stop-output/lint.log.
            Fix: Fix these issues in ${project.root}, then end the turn again, which lints the changed files again.
          `,
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the clang-tidy preset takes the sources, and no header, module interface or other file',
    () => {
      return Effect.gen(function* () {
        const project = yield* cppProject(CHECKS);

        yield* writeFiles(project.root, {
          'a.c': '',
          'b.cc': '',
          'c.cpp': '',
          'd.cxx': '',
          'e.c++': '',
          'f.m': '',
          'g.mm': '',
          'h.h': '',
          'i.hpp': '',
          'j.inl': '',
          'k.cppm': '',
          'l.txt': '',
        });
        const { calls } = yield* lintStop(project);

        assert.deepStrictEqual(calls, ['--quiet --use-color=false --warnings-as-errors=* a.c b.cc c.cpp d.cxx e.c++ f.m g.mm']);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the clang-tidy preset does not run where there is no .clang-tidy',
    () => {
      return Effect.gen(function* () {
        const project = yield* cppProject({});

        yield* writeFiles(project.root, {
          'src/first.cpp': 'int *nothing() { return 0; }\n',
        });
        const outcome = yield* lintStop(project);

        assert.deepStrictEqual(outcome, {
          blocked: '',
          calls: [],
        });
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a missing clang-tidy blocks the stop with how to install it',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(CPP_CONFIG, CHECKS);

        yield* writeFiles(project.root, {
          'src/first.cpp': 'int first();\n',
        });

        // The machine's own folders may hold a clang-tidy.
        const { blocked } = yield* lintStop({
          ...project,
          variables: {
            PATH: project.bin,
          },
        });

        assert.strictEqual(
          blocked,
          unindent`
            clang-tidy is not on PATH, so the changed files it takes were not linted; install clang-tidy, such as with \`apt install clang-tidy\`, or with \`brew install llvm\` and its \`bin\` folder put on PATH.
            Fix: Make every linter run in ${project.root}, then end the turn again, which lints the changed files again.
          `,
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
