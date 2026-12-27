import { assert, layer } from '@effect/vitest';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Record, Struct } from 'effect';

import { afterEdit, editedIn, formatConfig, formatOutcome, formatProject } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that formats C and C++ where the project says how.
 */
const CPP_CONFIG = formatConfig([
  {
    preset: 'clang-format',
  },
]);

/**
 * A project's style.
 */
const STYLE: FileTree = {
  '.clang-format': 'BasedOnStyle: LLVM\n',
};

/**
 * The sources, headers and module interfaces a C, C++ or Objective-C project holds.
 */
const TAKEN = [
  'main.c',
  'src/app.cpp',
  'src/app.cc',
  'src/app.cxx',
  'src/app.c++',
  'mac/view.m',
  'mac/view.mm',
  'include/app.h',
  'include/app.hpp',
  'include/app.hh',
  'include/app.hxx',
  'include/app.h++',
  'include/app.inl',
  'include/app.ipp',
  'include/app.tpp',
  'src/app.cppm',
  'src/app.ccm',
  'src/app.ixx',
];

/**
 * Files beside them that clang-format is not run on.
 */
const NOT_TAKEN = ['CMakeLists.txt', 'tools/build.ts'];

layer(SESSION_STATE_LAYER)('format-on-edit for C and C++', (it) => {
  it.effect('the clang-format preset formats an edited source, header or module where .clang-format is, and no other file', () => {
    return Effect.gen(function* () {
      const project = yield* formatProject(CPP_CONFIG, {
        files: Struct.assign(
          STYLE,
          Record.fromIterableWith([...TAKEN, ...NOT_TAKEN], (file) => {
            return [file, ''];
          }),
        ),
        onPath: ['clang-format'],
      });

      yield* Effect.forEach(
        [...NOT_TAKEN, ...TAKEN],
        (file) => {
          return formatOutcome(project, editedIn(project.root, file));
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      const { calls } = yield* formatOutcome(project, editedIn(project.root, 'README.md'));

      assert.deepStrictEqual(
        calls,
        Array.map(TAKEN, (file) => {
          return `clang-format in ${project.root}: -i --fallback-style=none ${project.root}/${file}`;
        }),
      );
    });
  });

  it.effect('the clang-format preset leaves a source and a header alone where there is no .clang-format', () => {
    return Effect.gen(function* () {
      const files = {
        files: {
          'include/app.h': '',
          'src/app.cpp': '',
        },
        onPath: ['clang-format'],
      };

      const source = yield* afterEdit(CPP_CONFIG, files, 'src/app.cpp');
      const header = yield* afterEdit(CPP_CONFIG, files, 'include/app.h');

      assert.deepStrictEqual([source.calls, source.stderr, header.calls, header.stderr], [[], [], [], []]);
    });
  });

  it.effect('a missing clang-format leaves a note that says how to install it, and the edit stands', () => {
    return Effect.gen(function* () {
      const { calls, verdict } = yield* afterEdit(
        CPP_CONFIG,
        {
          files: {
            ...STYLE,
            'src/app.cpp': '',
          },
        },
        'src/app.cpp',
      );

      assert.deepStrictEqual(calls, []);
      assert.deepStrictEqual(verdict.context, Option.some('format-on-edit: clang-format is not on PATH, so the edited file was not formatted; install clang-format, such as with `brew install clang-format` or `apt install clang-format`.'));
      assert.isTrue(Option.isNone(verdict.denial));
    });
  });
});
