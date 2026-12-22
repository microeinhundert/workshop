import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { CommentGitUnanswered, CommentSourcesMissing, CommentSourcesOutside } from '#src/features/comments/model/comment-failures.ts';
import { CARELESS, carelessStage, DOCUMENTED, LAID_OUT, ONE_LINE, runComments, stageRepository, UNDOCUMENTED } from '#tests/helpers/careless-stage.ts';

/**
 * A text whose lines end as Windows ends them.
 */
const withCarriageReturns = String.replaceAll('\n', '\r\n');

/**
 * Bytes that are no UTF-8: {@link CARELESS} with a letter of an older encoding at its end.
 */
const NOT_UTF_8 = Uint8Array.from([...new TextEncoder().encode(`${CARELESS}#undef `), 0xe9, 0x0a]);

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Comments command on the files it reads and writes', (it) => {
  it.effect("takes a name from the stage's folder or the repository's alone, and fails on a place outside the stage without writing there", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* carelessStage;
      const around = path.join(root, '../../..');

      yield* writeFiles(around, {
        'Outer.h': CARELESS,
        'repository/apps/other/Other.h': CARELESS,
      });

      const outer = yield* runComments(root, ['--fix', 'Outer.h']);
      const absolute = yield* runComments(root, ['--fix', path.join(around, 'Outer.h')]);
      const other = yield* runComments(root, ['--fix', 'Source/Perihelion/Bars.h', 'apps/other/Other.h']);
      const above = yield* runComments(root, ['--fix', '../..']);

      assertFailure(
        outer,
        CommentSourcesMissing.make({
          message: "comments: no such file: Outer.h. Name files from the stage's folder or the repository's; `git diff --name-only --diff-filter=d` leaves deleted ones out.",
          names: ['Outer.h'],
        }),
      );
      assertFailure(
        absolute,
        CommentSourcesOutside.make({
          message: `comments: outside the stage's folder, whose Source/ and Shaders/ alone are checked: ${path.join(around, 'Outer.h')}.`,
          names: [path.join(around, 'Outer.h')],
        }),
      );
      assertFailure(
        other,
        CommentSourcesOutside.make({
          message: "comments: outside the stage's folder, whose Source/ and Shaders/ alone are checked: apps/other/Other.h.",
          names: ['apps/other/Other.h'],
        }),
      );
      assertFailure(
        above,
        CommentSourcesOutside.make({
          message: "comments: outside the stage's folder, whose Source/ and Shaders/ alone are checked: ../...",
          names: ['../..'],
        }),
      );

      const outerText = yield* fileSystem.readFileString(path.join(around, 'Outer.h'));
      const headerText = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Bars.h'));

      assert.strictEqual(outerText, CARELESS);
      assert.strictEqual(headerText, CARELESS);
    });
  });

  it.effect('leaves what the build and the reflection tool write, and what git ignores, out of a folder it is given and where they are named', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* stageRepository({
        '.gitignore': '/Intermediate/\nLocal.h\nLocal*Quoted.h\n',
        'Source/Bars.h': CARELESS,
      });

      const written = ['Intermediate/Build/Bars.h', 'Source/Bars.generated.h', 'Source/Bars.gen.cpp', 'Source/Local.h', 'Source/Local"Quoted.h', 'tests/Bars.h'];

      yield* Effect.forEach(
        written,
        (file) => {
          return writeFiles(root, {
            [file]: CARELESS,
          });
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      yield* runComments(root, ['--fix', '.']);

      const named = yield* runComments(root, ['--fix', ...written]);
      const printed = yield* TestConsole.logLines;

      const texts = yield* Effect.forEach(
        written,
        (file) => {
          return fileSystem.readFileString(path.join(root, file));
        },
        {
          concurrency: 1,
        },
      );

      assertSuccess(named, undefined);
      assert.deepStrictEqual(printed, ['fixed Source/Bars.h', `Source/Bars.h:6 ${UNDOCUMENTED}`, 'comments: none of the files is C++, C# or HLSL of Source/ or Shaders/']);
      assert.deepStrictEqual(texts, [CARELESS, CARELESS, CARELESS, CARELESS, CARELESS, CARELESS]);
    });
  });

  it.effect('keeps the line breaks and the byte order mark of a file it lays out, and finds nothing wrong with a block between them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* stageRepository({
        'Source/Bars.h': `\uFEFF${withCarriageReturns(CARELESS)}`,
        'Source/Beats.h': withCarriageReturns(DOCUMENTED),
      });

      const documented = yield* runComments(root, ['Source/Beats.h']);

      yield* runComments(root, ['--fix', 'Source/Bars.h']);

      const bytes = yield* fileSystem.readFile(path.join(root, 'Source/Bars.h'));

      assertSuccess(documented, undefined);
      assert.deepStrictEqual(bytes, new TextEncoder().encode(`\uFEFF${withCarriageReturns(LAID_OUT)}`));
    });
  });

  it.effect('leaves a file whose bytes are no UTF-8 as it is, and says so, since writing its text would change them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* stageRepository({
        'Source/Bars.h': '',
      });

      const file = path.join(root, 'Source/Bars.h');

      yield* fileSystem.writeFile(file, NOT_UTF_8);
      yield* runComments(root, ['--fix', 'Source/Bars.h']);

      const printed = yield* TestConsole.logLines;
      const bytes = yield* fileSystem.readFile(file);

      assert.deepStrictEqual(bytes, NOT_UTF_8);
      assert.deepStrictEqual(printed, ['left Source/Bars.h as it is: it is not UTF-8, so writing its comments would change its other bytes', `Source/Bars.h:1 ${ONE_LINE}`, `Source/Bars.h:4 ${UNDOCUMENTED}`]);
    });
  });

  it.effect('reports the path of a document in a comment that the repository does not hold from its root, and none of a site or a pattern', () => {
    return Effect.gen(function* () {
      const root = yield* stageRepository({
        'docs/haze.md': '# Haze\n',
        'Source/Haze.h': unindent`
          /**
           * The haze (\`apps/stage/docs/haze.md\`), as docs/haze.md
           * measures it, https://example.com/docs/haze.md and \`<Stage>/docs/*.md\` tell and apps/stage/docs/gone.md told.
           * A path broken in two is reported as that alone: apps/stage/docs/
           * haze.md.
           */
          constexpr double Haze = 1.0; // Read off haze.md.

        `,
      });

      yield* runComments(root, ['Source/Haze.h']);

      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [
        'Source/Haze.h:2 document-path: `docs/haze.md` is no document of the repository: write its path from the repository root.',
        'Source/Haze.h:3 document-path: `apps/stage/docs/gone.md` is no document of the repository: write its path from the repository root.',
        'Source/Haze.h:4 section-citation: the path of a document is broken in two: write it as one word, so the citation can be checked.',
        'Source/Haze.h:7 document-path: `haze.md` is no document of the repository: write its path from the repository root.',
      ]);
    });
  });

  it.effect('fails in the words of git, with what to do, where the stage lies in no git checkout', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'Source/Bars.h': CARELESS,
      });

      const answer = yield* runComments(root, ['Source/Bars.h']);
      const refused = yield* Effect.flip(Effect.fromResult(answer));

      assert.instanceOf(refused, CommentGitUnanswered);
      assert.include(refused.message, 'not a git repository');
      assert.include(refused.message, 'Run it in a git checkout of the repository.');
    });
  });
});
