import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { scanModule } from '#src/features/exports/model/module-scan.ts';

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

describe('module scan', () => {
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
    {
      code: `const x = \`\${f(\`\${a}/\${b}\`, g('\\\\', '/'))}:\${c}\``,
      form: 'a template nesting a template with a slash between its substitutions',
    },
    {
      code: `const x = \`\${f({ a: \`/\${b}\` })}\``,
      form: 'a template whose substitution holds braces and a template',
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

  it('reads no name where a destructured export nests a pattern or a default holds a comma', () => {
    assert.deepStrictEqual(scanModule('export const { a: { b }, c = f(1, 2) } = source;\n').declared, []);
  });
});
