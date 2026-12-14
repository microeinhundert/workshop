import { assert, describe, it } from '@effect/vitest';

import { loadedSpecifiers, unreadImports } from '#tests/helpers/module-imports.ts';

describe('Module imports', () => {
  it('reads the specifier of every import and re-export Node evaluates, whatever its clause', () => {
    const text = [
      "import { a, type B } from '#src/a.ts';",
      "import data from '#data/data.json' with { type: 'json' };",
      "import * as names from './names.ts';",
      "import fallback, { c as renamed } from '@scope/package/entry';",
      "import './side-effect.ts';",
      "export { d as e } from '#src/d.ts';",
      "export * from '#src/all.ts';",
      "export * as grouped from '#src/grouped.ts';",
      "import {\n  f,\n  g,\n} from '#src/long.ts';",
      "import { type OnlyTypes } from '#src/kept.ts';",
    ].join('\n');

    assert.deepStrictEqual(loadedSpecifiers(text), ['#src/a.ts', '#data/data.json', './names.ts', '@scope/package/entry', './side-effect.ts', '#src/d.ts', '#src/all.ts', '#src/grouped.ts', '#src/long.ts', '#src/kept.ts']);
    assert.deepStrictEqual(unreadImports(text), []);
  });

  it('leaves out an import and a re-export of types alone, which Node erases', () => {
    const text = ["import type { A } from '#src/a.ts';", "import type B from '#src/b.ts';", "export type { C } from '#src/c.ts';", "export type * from '#src/d.ts';"].join('\n');

    assert.deepStrictEqual(loadedSpecifiers(text), []);
    assert.deepStrictEqual(unreadImports(text), []);
  });

  it('names every import it cannot follow: a dynamic one, a required one, a specifier that is no single-quoted text', () => {
    const text = [
      "const later = import('#src/later.ts');",
      "const required = require('./required.cjs');",
      'import { a } from "#src/double.ts";',
      'export * from `#src/template.ts`;',
      "const resolved = import.meta.resolve('#src/resolved.ts');",
      "const two = 2\n  * (await import('./hidden.ts')).two;",
    ].join('\n');

    assert.deepStrictEqual(unreadImports(text), [
      "const later = import('#src/later.ts');",
      "const required = require('./required.cjs');",
      'import { a } from "#src/double.ts";',
      'export * from `#src/template.ts`;',
      "const resolved = import.meta.resolve('#src/resolved.ts');",
      "* (await import('./hidden.ts')).two;",
    ]);
  });

  it('passes over a comment that writes an import, and not over the code after a comment on its line', () => {
    const text = ['/**', " * As `import('#src/a.ts')` would, or `import x from 'y'`.", ' */', "// import { a } from '#src/a.ts';", "/* note */ import('#src/b.ts');"].join('\n');

    assert.deepStrictEqual(loadedSpecifiers(text), []);
    assert.deepStrictEqual(unreadImports(text), ["import('#src/b.ts');"]);
  });
});
