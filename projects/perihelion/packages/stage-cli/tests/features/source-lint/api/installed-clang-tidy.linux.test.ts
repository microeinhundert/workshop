import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printing, temporaryDirectory, UNSTARTABLE } from '@microeinhundert/test-kit';
import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Effect, Function } from 'effect';

import { ClangTidyUnusable } from '#src/features/source-lint/model/lint-failures.ts';
import { LINUX } from '#src/shared/model/engine-platform.ts';
import { linesOf, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { PINNED_MAJOR } from '#tests/helpers/stand-in-clang-tidy.ts';
import { homebrewAnswers, locatedOn, PINNED_LLVM } from '#tests/helpers/stand-in-homebrew.ts';

layer(NodeServices.layer)('clang-tidy on Linux', (it) => {
  it.effect('finds on Linux the clang-tidy of the pinned major’s own name on the path before a plain one', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        [`clang-tidy-${PINNED_MAJOR}`]: '',
        'clang-tidy': '',
      });

      const { processes, result } = yield* withScriptedProcesses(
        locatedOn(
          {
            path: `/nowhere:${folder}`,
            platform: LINUX,
          },
          [],
        ),
        homebrewAnswers(UNSTARTABLE, printing(PINNED_LLVM)),
      );

      const found = yield* Effect.fromResult(result);

      assert.strictEqual(found.version, formatter.version);
      assert.include(linesOf(processes), `${folder}/clang-tidy-${PINNED_MAJOR} --version`);
    });
  });

  it.effect('passes over an entry of the path that is no folder, and takes the pinned major’s own name from a later folder', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        [`later/clang-tidy-${PINNED_MAJOR}`]: '',
        file: '',
        'plain/clang-tidy': '',
      });

      const { processes, result } = yield* withScriptedProcesses(
        locatedOn(
          {
            path: `${folder}/file:${folder}/plain:${folder}/later`,
            platform: LINUX,
          },
          [],
        ),
        homebrewAnswers(UNSTARTABLE, printing(PINNED_LLVM)),
      );

      yield* Effect.fromResult(result);
      assert.include(linesOf(processes), `${folder}/later/clang-tidy-${PINNED_MAJOR} --version`);
    });
  });

  it.effect('names an install step of Linux where none is installed there', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(
        locatedOn(
          {
            path: '/nowhere',
            platform: LINUX,
          },
          [],
        ),
        Function.constant(UNSTARTABLE),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ClangTidyUnusable);
      assert.include(failure.message, `uv tool install clang-tidy==${formatter.version}`);
    });
  });
});
