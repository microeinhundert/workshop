import { assert, describe, it } from '@effect/vitest';
import { Array, Order } from 'effect';

import { chunksInImportCycles, staticImports } from '#tooling/compile-hints/import-cycles.ts';

describe('import cycles', () => {
  describe('staticImports', () => {
    it("gives the chunks a chunk imports or re-exports statically, by their paths in the bundle, leaving out Node's modules and dynamic imports", () => {
      const chunk = 'import{a}from"../Latch-X.mjs";import"node:fs";export{b}from"./c.mjs";export*from"./d.mjs";const e=()=>import("./e.mjs");';

      assert.deepStrictEqual(staticImports('effect/cli.mjs', chunk), ['Latch-X.mjs', 'effect/c.mjs', 'effect/d.mjs']);
    });
  });

  describe('chunksInImportCycles', () => {
    it('gives the chunks that import themselves through their static imports', () => {
      const cyclic = chunksInImportCycles({
        'a.mjs': ['b.mjs'],
        'b.mjs': ['a.mjs', 'c.mjs'],
        'c.mjs': [],
        'd.mjs': ['d.mjs'],
        'e.mjs': ['a.mjs'],
      });

      assert.deepStrictEqual(Array.sort(Array.fromIterable(cyclic), Order.String), ['a.mjs', 'b.mjs', 'd.mjs']);
    });
  });
});
