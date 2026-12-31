import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { printedBy } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Record, String } from 'effect';

import { CommentFindingsReported } from '#src/features/comments/model/comment-failures.ts';
import { DOCUMENTED, runComments, stageRepository } from '#tests/helpers/careless-stage.ts';

/**
 * Words that run past the width of a comment line.
 */
const WIDE = String.repeat('the light that falls on the haze and ', 5);

/**
 * Build files whose strings, and whose code that an `#if` skips, a reader without a C# compiler takes for comments: a
 * verbatim interpolated string, an interpolated one whose braces hold a verbatim string and one whose braces hold an
 * object over several lines, a string that writes a header, and a comment that opens where the compiler does not read.
 */
const BUILD_FILES = {
  'Source/Header.Build.cs': 'string Header = $@"// Generated for {Name("x")}\n// The version of the build.\n#define VERSION {Version}\n";\n',
  'Source/Nested.Build.cs': `string Nested = $"{ F(@"\n// ${WIDE}\n") }";\n`,
  'Source/Object.Build.cs': `string Object = $"{ F(new {\nA = "\n// ${WIDE}" }) }";\n`,
  'Source/Skipped.Build.cs': '#if false\n/** opens and never closes\n#endif\npublic class Stage\n{\n\tpublic string Root;\n\t/** The other. */\n\tpublic string Other;\n}\n',
  'Source/Verbatim.Build.cs': `string Verbatim = $@"a{ F("b") }\n// ${WIDE}\n";\n`,
};

/**
 * A build file whose comments have each fault that the fixer writes in C++ and HLSL.
 */
const CARELESS_BUILD_FILE = `/// <summary>The stage.</summary>\npublic class Stage\n{\n\t/** The root. */\n\tpublic string Root;\n\n\t// ${WIDE}\n\tpublic string Other;\n}\n`;

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Comments command on C#', (it) => {
  it.effect('--fix leaves every byte of a build file as it is, and says of no problem in one that it would settle it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const files = {
        ...BUILD_FILES,
        'Source/Careless.Build.cs': CARELESS_BUILD_FILE,
      };

      const root = yield* stageRepository(files);
      const { logText } = yield* printedBy(runComments(root, ['--fix', 'Source']));

      const texts = yield* Effect.forEach(
        Record.keys(files),
        (file) => {
          return fileSystem.readFileString(path.join(root, file));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(texts, Record.values(files));
      assert.include(logText, 'Source/Careless.Build.cs:1 doc-form: ');
      assert.include(logText, 'Source/Careless.Build.cs:7 doc-form: ');
      assert.notInclude(logText, '--fix');
      assert.notInclude(logText, 'fixed ');
    });
  });

  it.effect('fails on the layout in a check of the whole source too, and does not say that --fix would settle it', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        'Shaders/Beats.ush': DOCUMENTED,
        'Source/Stage.Target.cs': '/// <summary>The stage.</summary>\npublic class Stage\n{\n}\n',
      });

      const { logText, value } = yield* printedBy(runComments(root, []));

      assertFailure(
        value,
        CommentFindingsReported.make({
          count: 1,
          message: 'comments: 1 problem in 1 of 2 files, listed above.',
        }),
      );
      assert.include(logText, 'Source/Stage.Target.cs:1 doc-form: ');
      assert.include(logText, '(by hand, as every comment of C#)');
      assert.notInclude(logText, '--fix');
    });
  });
});
