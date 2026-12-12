import { assert, describe, it } from '@effect/vitest';

import { strayExportTargets } from '#src/features/workspace/lib/export-targets.ts';

describe('stray export targets', () => {
  it('names every TypeScript target outside an entry, in the order the map lists them', () => {
    const found = strayExportTargets({
      '.': './src/app/kit.ts',
      './model': {
        default: './src/shared/model/kit.ts',
        types: './src/shared/model/kit.d.ts',
      },
      './view': ['./src/features/view/ui/view.tsx', null],
    });

    assert.deepStrictEqual(found, ['./src/shared/model/kit.ts', './src/features/view/ui/view.tsx']);
  });

  it('finds nothing in barrels, test helpers, configurations, tooling modules and files that are no source', () => {
    const found = strayExportTargets({
      '.': './src/app/kit.ts',
      './bundle': './tooling/vite/bundle.ts',
      './cli': './dist/cli.mjs',
      './styles.css': './src/shared/ui/styles.css',
      './testing': './tests/helpers/testing.ts',
      './tsconfig.json': './tsconfig.json',
      './types': './src/shared/model/kit.d.ts',
      './vite.config.ts': './vite.config.ts',
    });

    assert.deepStrictEqual(found, []);
  });

  it('names a configuration that is not at the package root', () => {
    assert.deepStrictEqual(strayExportTargets('./src/vite.config.ts'), ['./src/vite.config.ts']);
  });

  it('finds nothing where a package has no exports map', () => {
    assert.deepStrictEqual(strayExportTargets(undefined), []);
  });
});
