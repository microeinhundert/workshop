import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Order, Path, pipe, String } from 'effect';

import { boundaryUseReport, loadTimeBoundaryUses, offChunkExportsOf } from '#tooling/pack/chunk-boundary.ts';
import { BOUNDARY_ADVICE, OFF_CHUNK_EXPORTS } from '#tooling/pack/shell-syntax-chunk.ts';

/**
 * A module of the kit outside the shell parser's chunk, by its path in the repository.
 */
const OUTSIDE = 'projects/harness-kit/packages/harness-kit/src/features/protection/model/write-resolution.ts';

layer(NodeServices.layer)('loadTimeBoundaryUses', (it) => {
  it.each([
    {
      expected: ['ArrayValue'],
      source: "import { ArrayValue } from '@microeinhundert/harness-kit-shell-syntax';\nimport { Schema } from 'effect';\n\nconst isArray = Schema.is(ArrayValue);",
      use: 'Schema.is over a class of the parser, at the top level',
    },
    {
      expected: ['Word'],
      source: "import { Word } from '@microeinhundert/harness-kit-shell-syntax';\nimport { Schema } from 'effect';\n\nexport class Wrapped extends Schema.TaggedClass<Wrapped>()('Wrapped', { word: Word }) {}",
      use: 'a field of a class the module defines',
    },
    {
      expected: ['launchedCommand'],
      source: "import { launchedCommand } from '#src/shared/model/package-launchers.ts';\n\nconst LAUNCHED = launchedCommand(['npx', 'x']);",
      use: 'a call of a module of the chunk, imported by its alias',
    },
  ])('finds $use', ({ expected, source }) => {
    assert.deepStrictEqual(loadTimeBoundaryUses(OUTSIDE, source), expected);
  });

  it('reports a use as a symbol called at module level across the chunk boundary, with what to do', () => {
    assert.deepStrictEqual(boundaryUseReport('src/features/x/model/y.ts', ['launchedCommand']), [
      `src/features/x/model/y.ts: \`launchedCommand\` is used while its module loads (called or read at module level) but comes from across the shell parser chunk boundary, where it is still undefined when the chunks load in the other order, which fails only in the full suite or the bundle; ${BOUNDARY_ADVICE}`,
    ]);
  });

  it('reads the exports of the parser entry that come from a module outside its chunk, type exports left out', () => {
    const source = ["export { type ArgumentGrammar, argumentGrammar, optionsNamed, type ParsedArguments, readArguments } from '#src/features/invocation/model/argument-reading.ts';", "export { parse } from '#src/features/parser/model/parse.ts';"];

    assert.deepStrictEqual(offChunkExportsOf(Array.join(source, '\n')), ['argumentGrammar', 'optionsNamed', 'readArguments']);
  });

  it('passes a use inside a function or a method, a type, a property named alike and an import from the same side', () => {
    const source = [
      "import { type Script, ArrayValue, programName } from '@microeinhundert/harness-kit-shell-syntax';",
      "import { Schema } from 'effect';",
      "import { Unresolved } from './line-bindings.ts';",
      '',
      'const isArray = (part: unknown): part is ArrayValue => {',
      '  return Schema.is(ArrayValue)(part);',
      '};',
      'class Reader { read(script: Script) { return programName(script.text); } }',
      'const names = { ArrayValue: 1, programName: 2 };',
      'const other = names.ArrayValue;',
      'const known = Unresolved;',
    ];

    assert.deepStrictEqual(loadTimeBoundaryUses(OUTSIDE, Array.join(source, '\n')), []);
  });

  it('reads the boundary from the side of a module of the chunk too', () => {
    const source = "import { resolvePath } from '#src/features/protection/model/write-resolution.ts';\n\nconst HOME = resolvePath('/', 'home');";

    assert.deepStrictEqual(loadTimeBoundaryUses('projects/harness-kit/packages/harness-kit/src/features/protection/model/shell-writes.ts', source), ['resolvePath']);
  });

  it.effect('uses nothing a module imports across the boundary while it loads, since the two chunks import each other', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = path.join(import.meta.dirname, '..', '..', '..');

      const entries = yield* fileSystem.readDirectory(path.join(root, 'src'), {
        recursive: true,
      });

      const modules = Array.filter(entries, String.endsWith('.ts'));

      const found = yield* Effect.forEach(
        modules,
        Effect.fnUntraced(function* (module) {
          const source = yield* fileSystem.readFileString(path.join(root, 'src', module));

          return boundaryUseReport(`src/${module}`, loadTimeBoundaryUses(`projects/harness-kit/packages/harness-kit/src/${module}`, source));
        }),
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(pipe(found, Array.flatten), []);
    });
  });

  it.effect('lists in OFF_CHUNK_EXPORTS exactly the exports the parser entry takes from the module outside the chunk, so the list cannot drift from the entry', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const entry = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', '..', '..', 'shell-syntax', 'src', 'app', 'shell-syntax.ts'));

      assert.deepStrictEqual(Array.sort(offChunkExportsOf(entry), Order.String), Array.sort(OFF_CHUNK_EXPORTS, Order.String));
    });
  });

  it.effect('keeps the parser package free of side effects, which lets the bundler place its leaf module apart from the rest', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const manifest = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', '..', '..', 'shell-syntax', 'package.json'));

      assert.include(manifest, '"sideEffects": false');
    });
  });
});
