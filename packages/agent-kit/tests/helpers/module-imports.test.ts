import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { loadedSpecifiers, unreadImports } from '#tests/helpers/module-imports.ts';

describe('Module imports', () => {
  it('reads the specifier of every import and re-export Node evaluates, whatever its clause', () => {
    const text = unindent`
      import { a, type B } from '#src/a.ts';
      import data from '#data/data.json' with { type: 'json' };
      import * as names from './names.ts';
      import fallback, { c as renamed } from '@scope/package/entry';
      import './side-effect.ts';
      export { d as e } from '#src/d.ts';
      export * from '#src/all.ts';
      export * as grouped from '#src/grouped.ts';
      import {
        f,
        g,
      } from '#src/long.ts';
      import { type OnlyTypes } from '#src/kept.ts';
    `;

    assert.deepStrictEqual(loadedSpecifiers(text), ['#src/a.ts', '#data/data.json', './names.ts', '@scope/package/entry', './side-effect.ts', '#src/d.ts', '#src/all.ts', '#src/grouped.ts', '#src/long.ts', '#src/kept.ts']);
    assert.deepStrictEqual(unreadImports(text), []);
  });

  it('leaves out an import and a re-export of types alone, which Node erases', () => {
    const text = unindent`
      import type { A } from '#src/a.ts';
      import type B from '#src/b.ts';
      export type { C } from '#src/c.ts';
      export type * from '#src/d.ts';
    `;

    assert.deepStrictEqual(loadedSpecifiers(text), []);
    assert.deepStrictEqual(unreadImports(text), []);
  });

  it('reads the import after a declaration of types that ends without a semicolon', () => {
    const text = unindent`
      export type { A }
      import { b } from '#src/b.ts'
    `;

    assert.deepStrictEqual(loadedSpecifiers(text), ['#src/b.ts']);
  });

  it('names every import it cannot follow: a dynamic one, a required one, a resolved one', () => {
    const text = unindent`
      const later = import('#src/later.ts');
      const required = require('./required.cjs');
      const resolved = import.meta.resolve('#src/resolved.ts');
      const two = 2
        * (await import('./hidden.ts')).two;
      const folder = import.meta.dirname;
      const file = import.meta.filename;
    `;

    assert.deepStrictEqual(loadedSpecifiers(text), []);
    assert.deepStrictEqual(unreadImports(text), ["import('#src/later.ts')", 'require', 'import.meta', "import('./hidden.ts')"]);
  });

  it('reads a specifier in double quotes as one in single quotes', () => {
    assert.deepStrictEqual(loadedSpecifiers('import { a } from "#src/double.ts";'), ['#src/double.ts']);
  });

  it('names an import after a text that opens a comment, which hides nothing from Node', () => {
    const text = unindent`
      const note = \`
      /* opens no comment
      \`;
      const hidden = await import('./hidden.ts');
      const close = '*/';
    `;

    assert.deepStrictEqual(unreadImports(text), ["import('./hidden.ts')"]);
  });

  it('names what loads a module without an import: a made require, a built-in module by name, a loader hook, evaluated text', () => {
    const made = unindent`
      import { createRequire } from 'node:module';
      const loaded = createRequire(import.meta.url)('./loaded.cjs');
    `;

    assert.isNotEmpty(unreadImports(made));
    assert.isNotEmpty(unreadImports("const builtin = process.getBuiltinModule('node:module');"));
    assert.isNotEmpty(unreadImports("module.register('./hooks.mjs', base);"));
    assert.isNotEmpty(unreadImports("const loaded = eval('import(name)');"));
    assert.isNotEmpty(unreadImports("const load = new Function('name', 'return import(name)');"));
    assert.isNotEmpty(unreadImports("import * as vm from 'node:vm';"));
    assert.isNotEmpty(unreadImports('const meta = import.meta;'));
    assert.isNotEmpty(unreadImports("import loaded = require('./loaded.cjs');"));
  });

  it('names `Function` wherever it is reached but as the module of Effect whose members a module reads', () => {
    assert.isNotEmpty(unreadImports("const made = globalThis.Function('return 1');"));
    assert.isNotEmpty(unreadImports('const Made = Function;'));
    assert.isNotEmpty(unreadImports("const made = (() => {}).constructor('return 1');"));
    assert.isNotEmpty(unreadImports("const made = Reflect.construct(Function, ['return 1']);"));
  });

  it('passes over the `Function` module of Effect read by its members, and over the constructor of a class', () => {
    const text = unindent`
      import { Function } from 'effect';
      export const one = Function.constant(1);
      export class Held {
        constructor(readonly value: number) {}
      }
    `;

    assert.deepStrictEqual(unreadImports(text), []);
  });

  it.each([
    {
      module: 'child_process',
    },
    {
      module: 'cluster',
    },
    {
      module: 'inspector',
    },
    {
      module: 'module',
    },
    {
      module: 'vm',
    },
    {
      module: 'worker_threads',
    },
  ])('names the built-in module $module, which runs code no import states, with the node: prefix and without', ({ module }) => {
    assert.deepStrictEqual(unreadImports(`import '${module}';`), [module]);
    assert.deepStrictEqual(unreadImports(`import * as held from 'node:${module}';`), [`node:${module}`]);
  });

  it('names a text it cannot parse, whose imports are unknown', () => {
    assert.isNotEmpty(unreadImports('import { from;'));
  });

  it('passes over a comment and a text that write an import, and not over the code beside them', () => {
    const text = unindent`
      /**
       * As \`import('#src/a.ts')\` would, or \`import x from 'y'\`.
       */
      // import { a } from '#src/a.ts';
      /* note */ import('#src/b.ts');
      const pattern = 'src/**/*.ts'; import('#src/c.ts'); /* closed */
      const message = "import x from 'y' and require('z')";
    `;

    assert.deepStrictEqual(loadedSpecifiers(text), []);
    assert.deepStrictEqual(unreadImports(text), ["import('#src/b.ts')", "import('#src/c.ts')"]);
  });
});
