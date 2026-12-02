import { assert, describe, it } from '@effect/vitest';

import { flagEndedCoverageScripts, isOpenCoverageScript } from '#src/features/workspace/lib/coverage-scripts.ts';

describe('coverage scripts', () => {
  describe('isOpenCoverageScript', () => {
    it('accepts `vp test` with the coverage switch set before it', () => {
      assert.isTrue(isOpenCoverageScript('STUDIO_COVERAGE=true vp test'));
    });

    it('refuses a script that ends in a flag, which takes a trailing `run` as its value or a file filter', () => {
      assert.isFalse(isOpenCoverageScript('vp test --coverage'));
      assert.isFalse(isOpenCoverageScript('STUDIO_COVERAGE=true vp test --coverage --testTimeout=30000'));
    });

    it('refuses a script that passes `vp test` a flag and its value', () => {
      assert.isFalse(isOpenCoverageScript('STUDIO_COVERAGE=true vp test --project unit'));
    });

    it('refuses a script without the coverage switch', () => {
      assert.isFalse(isOpenCoverageScript('vp test'));
    });
  });

  describe('flagEndedCoverageScripts', () => {
    it('names the packages whose script passes `vp test` arguments of its own', () => {
      const offenders = flagEndedCoverageScripts({
        'apps/site': 'STUDIO_COVERAGE=true vp test',
        'packages/effect-kit': 'vp test --coverage',
        'packages/image-search': 'vp test --project unit --coverage',
      });

      assert.deepStrictEqual(offenders, {
        'packages/effect-kit': 'vp test --coverage',
        'packages/image-search': 'vp test --project unit --coverage',
      });
    });
  });
});
