import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { exportUsages, type LinkedModule } from '#src/features/exports/model/export-usage.ts';
import { scanModule } from '#src/features/exports/model/module-scan.ts';

/**
 * A module of the given text whose specifiers `./name` resolve to `/name.ts`.
 */
const moduleOf = (path: string, text: string): LinkedModule => {
  return {
    isTest: false,
    path,
    scan: scanModule(text),
    targets: (specifier) => {
      return [`/${pipe(specifier, String.replace('./', ''))}.ts`];
    },
  };
};

describe('export usages', () => {
  it('reaches an export through two levels of `export *` from a root', () => {
    const modules = [moduleOf('/index.ts', "export * from './mid';\n"), moduleOf('/mid.ts', "export * from './leaf';\n"), moduleOf('/leaf.ts', 'export const x = 1;\n')];

    assert.deepStrictEqual(exportUsages(modules, ['/index.ts'], ['/leaf.ts']), []);
  });

  it('still reports an export nothing reaches', () => {
    const modules = [moduleOf('/index.ts', "export * from './mid';\n"), moduleOf('/mid.ts', 'export const y = 1;\n'), moduleOf('/leaf.ts', 'export const x = 1;\n')];

    assert.deepStrictEqual(exportUsages(modules, ['/index.ts'], ['/leaf.ts']), [
      {
        file: '/leaf.ts',
        kind: 'unused',
        name: 'x',
      },
    ]);
  });

  it('reaches no default export through `export *`, at any depth', () => {
    const modules = [moduleOf('/index.ts', "export * from './mid';\n"), moduleOf('/mid.ts', "export * from './leaf';\n"), moduleOf('/leaf.ts', 'export default 1;\n')];

    assert.deepStrictEqual(exportUsages(modules, ['/index.ts'], ['/leaf.ts']), [
      {
        file: '/leaf.ts',
        kind: 'unused',
        name: 'default',
      },
    ]);
  });

  it('ends on a cycle of `export *`, and reaches each export of a module two paths re-export', () => {
    const modules = [moduleOf('/index.ts', "export * from './a';\nexport * from './b';\n"), moduleOf('/a.ts', "export * from './b';\nexport * from './index';\n"), moduleOf('/b.ts', "export * from './a';\nexport const x = 1;\n")];

    assert.deepStrictEqual(exportUsages(modules, ['/index.ts'], ['/b.ts']), []);
  });
});
