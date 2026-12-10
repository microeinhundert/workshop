import { assert, describe, it } from '@effect/vitest';

import { mismatchFinding, vitePlusPinMismatches } from '#src/features/workspace/lib/vite-plus-pins.ts';

/**
 * The `vite` alias that the vite-plus of the fixtures pins.
 */
const VITE_ALIAS = 'npm:@voidzero-dev/vite-plus-core@8.4.0';

/**
 * An alias of the release before.
 */
const STALE_VITE_ALIAS = 'npm:@voidzero-dev/vite-plus-core@8.3.0';

/**
 * What the vite-plus of the fixtures declares for `vite` and `vitest`.
 */
const VITE_PLUS_PINS = {
  vite: VITE_ALIAS,
  vitest: '5.1.2',
};

describe('vite-plus pins', () => {
  describe('vitePlusPinMismatches', () => {
    it('finds nothing when the alias, the override and coverage-v8 sit on the versions vite-plus pins', () => {
      const root = {
        folder: '.',
        manifest: {
          overrides: VITE_PLUS_PINS,
        },
      };

      const aligned = {
        folder: 'packages/effect-kit',
        manifest: {
          devDependencies: {
            '@vitest/coverage-v8': '5.1.2',
            vite: VITE_ALIAS,
          },
        },
      };

      assert.deepStrictEqual(vitePlusPinMismatches(VITE_PLUS_PINS, [root, aligned]), []);
    });

    it('names a stale `vite` alias with the spec to set', () => {
      const stale = {
        folder: '.',
        manifest: {
          overrides: {
            ...VITE_PLUS_PINS,
            vite: STALE_VITE_ALIAS,
          },
        },
      };

      assert.deepStrictEqual(vitePlusPinMismatches(VITE_PLUS_PINS, [stale]), [
        {
          current: STALE_VITE_ALIAS,
          expected: VITE_ALIAS,
          field: 'overrides',
          folder: '.',
          name: 'vite',
        },
      ]);
    });

    it('names a stale `vitest` override', () => {
      const stale = {
        folder: '.',
        manifest: {
          overrides: {
            ...VITE_PLUS_PINS,
            vitest: '5.0.0',
          },
        },
      };

      assert.deepStrictEqual(vitePlusPinMismatches(VITE_PLUS_PINS, [stale]), [
        {
          current: '5.0.0',
          expected: '5.1.2',
          field: 'overrides',
          folder: '.',
          name: 'vitest',
        },
      ]);
    });

    it('names a `@vitest/coverage-v8` that is not the vitest vite-plus pins, in any dependency field', () => {
      const ahead = {
        folder: 'packages/a',
        manifest: {
          devDependencies: {
            '@vitest/coverage-v8': '5.2.0',
          },
        },
      };

      const behind = {
        folder: 'packages/b',
        manifest: {
          dependencies: {
            '@vitest/coverage-v8': '5.0.0',
          },
        },
      };

      assert.deepStrictEqual(vitePlusPinMismatches(VITE_PLUS_PINS, [ahead, behind]), [
        {
          current: '5.2.0',
          expected: '5.1.2',
          field: 'devDependencies',
          folder: 'packages/a',
          name: '@vitest/coverage-v8',
        },
        {
          current: '5.0.0',
          expected: '5.1.2',
          field: 'dependencies',
          folder: 'packages/b',
          name: '@vitest/coverage-v8',
        },
      ]);
    });

    it('asks the root to declare both overrides when it declares none', () => {
      assert.deepStrictEqual(
        vitePlusPinMismatches(VITE_PLUS_PINS, [
          {
            folder: '.',
            manifest: {},
          },
        ]),
        [
          {
            current: undefined,
            expected: VITE_ALIAS,
            field: 'overrides',
            folder: '.',
            name: 'vite',
          },
          {
            current: undefined,
            expected: '5.1.2',
            field: 'overrides',
            folder: '.',
            name: 'vitest',
          },
        ],
      );
    });
  });

  describe('mismatchFinding', () => {
    it('names the file, the field, the current spec and the spec to set', () => {
      const finding = mismatchFinding({
        current: '5.2.0',
        expected: '5.1.2',
        field: 'devDependencies',
        folder: 'packages/a',
        name: '@vitest/coverage-v8',
      });

      assert.deepStrictEqual(finding, {
        fix: 'Set devDependencies["@vitest/coverage-v8"] in packages/a/package.json to "5.1.2".',
        message: 'packages/a/package.json: devDependencies["@vitest/coverage-v8"] is "5.2.0", but the installed vite-plus pins "5.1.2".',
        subject: 'packages/a/package.json: devDependencies["@vitest/coverage-v8"]',
      });
    });

    it('says a missing spec is missing', () => {
      const finding = mismatchFinding({
        current: undefined,
        expected: '5.1.2',
        field: 'overrides',
        folder: '.',
        name: 'vitest',
      });

      assert.strictEqual(finding.message, 'package.json: overrides["vitest"] is missing, but the installed vite-plus pins "5.1.2".');
    });
  });
});
