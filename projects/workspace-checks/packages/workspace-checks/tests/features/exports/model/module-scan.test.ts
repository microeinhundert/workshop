import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { scanModule } from '#src/features/exports/model/module-scan.ts';

/**
 * The repository's root, from this test's folder.
 */
const ROOT_SEGMENTS = ['..', '..', '..', '..', '..', '..', '..', '..'];

/**
 * The modules of the repository whose regex literals once swallowed the code after them.
 */
const SWALLOWED = [
  {
    file: 'apps/docs/src/shared/model/configuration-keys.ts',
  },
  {
    file: 'packages/oxlint-config/src/shared/lib/comment-units.ts',
  },
  {
    file: 'packages/repository-checks/src/features/workspace/lib/es-modules.ts',
  },
  {
    file: 'projects/harness-kit/packages/harness-kit/src/features/config/model/harness-config.ts',
  },
  {
    file: 'projects/harness-kit/packages/shell-syntax/src/features/lexer/model/word-lexer.ts',
  },
  {
    file: 'projects/release-kit/packages/release-kit/tests/helpers/site-scenario.ts',
  },
];

/**
 * The names a module text declares at the start of a line, read from the raw text.
 */
const lineStartExports = (text: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(/^export\s+(?:declare\s+)?(?:async\s+)?(?:const\s+enum|function\s*\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gmu),
    Array.fromIterable,
    Array.map((match) => {
      return match[1] ?? '';
    }),
  );
};

/**
 * Code that closes a template literal and a comment, as the code after a regex literal does in a real module.
 */
const CLOSERS = 'const closed = `t`; /* c */\n';

/**
 * The names a module declares after a statement of the given code.
 */
const declaredAfter = (code: string): readonly string[] => {
  return scanModule(`${code};\nexport const after = 1;\n${CLOSERS}`).declared;
};

layer(NodeServices.layer)('module scan', (it) => {
  it.each([
    {
      code: 'const x = /`/u',
      form: 'a regex holding a backtick',
    },
    {
      code: 'const x = /\\/*/u',
      form: 'a regex holding a comment start',
    },
    {
      code: 'const x = /[/`]/u',
      form: 'a regex with a slash in a character class',
    },
    {
      code: 'const x = /\\/`/u',
      form: 'a regex with an escaped slash',
    },
    {
      code: 'const f = () => { return /`/u }',
      form: 'a regex after a return',
    },
    {
      code: 'const x = typeof /`/u',
      form: 'a regex after a typeof',
    },
    {
      code: 'const x = test(/`/u)',
      form: 'a regex after an open parenthesis',
    },
    {
      code: 'const x = [1, /`/u]',
      form: 'a regex after a comma',
    },
  ])('reads the exports after $form', ({ code }) => {
    assert.deepStrictEqual(declaredAfter(code), ['after']);
  });

  it('reads an export whose value is a regex literal, and the one after it', () => {
    assert.deepStrictEqual(declaredAfter('export const before = /`/u'), ['before', 'after']);
    assert.deepStrictEqual(declaredAfter('export const before = /[`/]/gu'), ['before', 'after']);
  });

  it('still reads a slash after a value as a division', () => {
    assert.deepStrictEqual(declaredAfter('const x = a / b / c; const y = (a) / 2 / `x`'), ['after']);
    assert.deepStrictEqual(declaredAfter("const x = a[0] / 2; const z = '/' + `/`"), ['after']);
  });

  it.effect.each(SWALLOWED)('reads every line-start export of $file', ({ file }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...ROOT_SEGMENTS, file));
      const expected = lineStartExports(text);

      assert.isAbove(expected.length, 0);
      assert.deepStrictEqual(Array.difference(expected, scanModule(text).declared), []);
    });
  });

  it('reads `export type * from` as a module re-exported in full', () => {
    assert.deepStrictEqual(scanModule("export type * from './a.ts';\nexport * from './b.ts';\n").stars, ['./a.ts', './b.ts']);
  });

  it('reads the dynamic import of a template literal without substitutions', () => {
    assert.deepStrictEqual(scanModule('const m = await import(`./x.ts`);\n').imports, [
      {
        name: '*',
        specifier: './x.ts',
      },
    ]);
  });

  it('reads string-named members of an import and an export', () => {
    const scan = scanModule("import { 'a-b' as ab, c } from './x.ts';\nexport { ab as \"d-e\" };\nexport { 'f-g' as h } from './y.ts';\n");

    assert.deepStrictEqual(
      Array.map(scan.imports, ({ name }) => {
        return name;
      }),
      ['a-b', 'c'],
    );
    assert.deepStrictEqual(scan.declared, ['d-e']);
    assert.deepStrictEqual(scan.reExports, [
      {
        exported: 'h',
        imported: 'f-g',
        specifier: './y.ts',
      },
    ]);
  });

  it('reads the names of a destructured export', () => {
    assert.deepStrictEqual(scanModule('export const { a, b: c, d = 1, ...rest } = source;\nexport const [e, f] = pair;\n').declared, ['a', 'c', 'd', 'rest', 'e', 'f']);
  });
});
