import { assert, describe, it } from '@effect/vitest';

import { packagePath } from '#src/shared/lib/package-path.ts';
import { LAYERED_ARCHITECTURE } from '#tests/helpers/layered-architecture.ts';

describe('Package paths', () => {
  it.each([
    {
      cwd: '/repo',
      filename: '/repo/apps/site/src/shared/rpc/contract.ts',
      name: 'a file below a linter started at the repository root',
    },
    {
      cwd: '/repo/apps/site',
      filename: '/repo/apps/site/src/shared/rpc/contract.ts',
      name: 'a file below a linter started at the package root',
    },
    {
      cwd: '/elsewhere',
      filename: '/repo/apps/site/src/shared/rpc/contract.ts',
      name: 'a file outside the directory the linter runs in',
    },
  ])('reads $name relative to its package root', ({ cwd, filename }) => {
    assert.strictEqual(packagePath(LAYERED_ARCHITECTURE, filename, cwd), 'src/shared/rpc/contract.ts');
  });

  it('keeps the path relative to the linter of a file outside the layers', () => {
    assert.strictEqual(packagePath(LAYERED_ARCHITECTURE, '/repo/apps/site/scripts/build.ts', '/repo/apps/site'), 'scripts/build.ts');
  });
});
