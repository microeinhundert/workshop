import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { measuredModules, moduleGrowth } from '#src/features/capture/model/bundle-modules.ts';
import { CapturedInteractionSchema, CapturedModulesSchema } from '#src/features/capture/model/captured-page.ts';

/**
 * The module sizes a capture of the library measured, beside an interaction.
 */
const CAPTURED = [
  CapturedInteractionSchema.make({
    inp: 48,
    name: 'library/viewer',
  }),
  CapturedModulesSchema.make({
    name: 'library/bundle-modules',
    sizes: {
      'effect/dist/Schema.js': 49_000,
      'src/app/ui/hydrate-entry.ts': 900,
    },
  }),
];

describe('Bundle modules', () => {
  it('reads the module sizes a capture measured, in the order of their names', () => {
    assert.deepStrictEqual(
      measuredModules(CAPTURED),
      Option.some({
        'effect/dist/Schema.js': 49_000,
        'src/app/ui/hydrate-entry.ts': 900,
      }),
    );
  });

  it('has no module sizes for a capture that measured none', () => {
    assert.isTrue(Option.isNone(measuredModules([])));
  });

  it('lists the modules that grew or are new, the largest growth first, and leaves out those that kept their size or shrank', () => {
    const earlier = {
      'effect/dist/Array.js': 7000,
      'effect/dist/Schema.js': 49_000,
      'src/app/ui/hydrate-entry.ts': 900,
      'src/shared/lib/byte-size-label.ts': 800,
    };

    const measured = {
      'effect/dist/ByteSize.js': 3400,
      'effect/dist/Schema.js': 49_000,
      'src/app/ui/hydrate-entry.ts': 940,
      'src/shared/lib/byte-size-label.ts': 600,
    };

    assert.deepStrictEqual(moduleGrowth(earlier, measured), ['effect/dist/ByteSize.js: new, 3400 B', 'src/app/ui/hydrate-entry.ts: +40 B (900 B to 940 B)']);
  });
});
