import { join } from 'node:path';

import { assert, describe, it } from '@effect/vitest';

import { mirroredTests } from '#src/shared/lib/misfiled-tests.ts';

/**
 * The fixture package whose modules a misfiled test is found beside.
 */
const FIXTURE_ROOT = join(import.meta.dirname, '..', '..', 'fixtures', 'layout-package');

describe('the modules a misfiled test is named after', () => {
  it('names the module and the folder that follows from it', () => {
    assert.deepStrictEqual(mirroredTests(FIXTURE_ROOT, 'tests/app/lint/boolean-matches.aspect.test.ts'), [
      {
        module: 'src/shared/lib/boolean-matches.ts',
        test: 'tests/shared/lib/boolean-matches.aspect.test.ts',
      },
    ]);
  });

  it('mirrors a command of scripts/ into tests/scripts/', () => {
    assert.deepStrictEqual(mirroredTests(FIXTURE_ROOT, 'tests/lint-run.test.ts'), [
      {
        module: 'scripts/lint-run.ts',
        test: 'tests/scripts/lint-run.test.ts',
      },
    ]);
  });

  it('finds nothing for a name no module has', () => {
    assert.deepStrictEqual(mirroredTests(FIXTURE_ROOT, 'tests/app/ghost.test.ts'), []);
  });
});
