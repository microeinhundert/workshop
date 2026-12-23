import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Function, Path, Predicate, Result, Schema, String } from 'effect';

import { referenceGenerator } from '#src/shared/lib/reference-generator.ts';

/**
 * How long a case may run: starting Node on a printer takes a second, far below it.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The reference the fixture printer prints.
 */
const Reference = Schema.Struct({
  title: Schema.String,
});

/**
 * A package folder with a printer that prints a reference, and the generator for it: its entry module sits in `dist/`,
 * as a built kit's does.
 */
const fixtureGenerator = Effect.fn('fixtureGenerator')(function* (printer: string) {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'dist/index.js': 'export {};',
    'tooling/print.mjs': printer,
  });

  const url = yield* path.toFileUrl(path.join(folder, 'dist', 'index.js'));

  return referenceGenerator({
    decode: Schema.decodeEffect(Schema.fromJsonString(Reference)),
    entry: () => {
      return url.href;
    },
    pages: (reference: typeof Reference.Type) => {
      return Effect.succeed([
        {
          file: 'reference/cli.mdx',
          text: `# ${reference.title}\n`,
        },
      ]);
    },
    printer: 'tooling/print.mjs',
    referenceFolder: 'reference',
  });
});

layer(NodeServices.layer)('referenceGenerator', (it) => {
  it.effect(
    'finds the package folder two folders above its entry, runs its printer there and decodes what it prints',
    () => {
      return Effect.gen(function* () {
        const generator = yield* fixtureGenerator('process.stdout.write(JSON.stringify({ title: process.cwd() }));');
        const reference = yield* generator.reference;
        const folder = yield* generator.folder;

        assert.strictEqual(reference.title, folder);
        assert.isFalse(String.endsWith(folder, '/dist'));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "fails with the cause a failing printer wrote, so the build's error says why",
    () => {
      return Effect.gen(function* () {
        const generator = yield* fixtureGenerator("process.stderr.write('the value could not be read'); process.exit(1);");
        const failure = yield* Effect.flip(generator.reference);

        assert.strictEqual(failure._tag, 'ReferenceUnreadable');
        assert.include(failure.message, 'exit code 1');
        assert.include(failure.message, 'the value could not be read');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect("keeps what the lookup of the kit's package threw, with the cause that error holds", () => {
    return Effect.gen(function* () {
      const absent = new Error('no such package', {
        cause: new Error('the folder is gone'),
      });

      const generator = referenceGenerator({
        decode: Effect.succeed,
        entry: () => {
          return Result.getOrThrowWith(Result.fail(absent), Function.identity);
        },
        pages: Function.constant(Effect.succeed([])),
        printer: 'tooling/print.mjs',
        referenceFolder: 'reference',
      });

      const failure = yield* Effect.flip(generator.folder);

      assertTrue(Predicate.isTagged(failure, 'ReferenceUnreadable'));
      assert.strictEqual(failure.cause, absent);
      assert.include(failure.message, "The kit's package does not resolve (Error: no such package)");
    });
  });

  it.effect(
    'writes the pages into the content folder, and removes a page whose source went away',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const generator = yield* fixtureGenerator('process.stdout.write(JSON.stringify({ title: "Printed" }));');
        const content = yield* fileSystem.makeTempDirectoryScoped();
        const stale = path.join(content, 'reference', 'gone.mdx');

        yield* writeFiles(content, {
          'reference/gone.mdx': 'stale',
        });

        const written = yield* generator.writeGeneratedPages(content);
        const text = yield* fileSystem.readFileString(path.join(content, 'reference', 'cli.mdx'));
        const staleKept = yield* fileSystem.exists(stale);

        assert.deepStrictEqual(written, ['reference/cli.mdx']);
        assert.strictEqual(text, '# Printed\n');
        assert.isFalse(staleKept);
      });
    },
    CASE_TIMEOUT,
  );
});
