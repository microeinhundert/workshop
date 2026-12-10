import { describe, expectTypeOf, it } from '@effect/vitest';
import { Effect } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { type ConfigEntryInput, type ConstructorEntryInput, defineConfig } from '#src/features/config/model/define-config.ts';
import type { FORBIDDEN_FILE } from '#tests/helpers/stand-in-check.ts';

/**
 * An entry of the stand-in constructor as a configuration types it.
 */
type ForbiddenFileEntry = ConstructorEntryInput<typeof FORBIDDEN_FILE>;

describe('defineConfig', () => {
  it("types an entry's options by the constructor its use names", () => {
    expectTypeOf<{
      readonly id: 'secrets';
      readonly options: {
        readonly files: readonly ['.env'];
      };
      readonly use: 'forbidden-file';
    }>().toExtend<ForbiddenFileEntry>();

    expectTypeOf<{
      readonly id: 'secrets';
      readonly options: {
        readonly files: '.env';
      };
      readonly use: 'forbidden-file';
    }>().not.toExtend<ForbiddenFileEntry>();

    expectTypeOf<{
      readonly id: 'secrets';
      readonly use: 'other-constructor';
    }>().not.toExtend<ForbiddenFileEntry>();
  });

  it('accepts a Check written in code beside the entries and returns the configuration as written', () => {
    const config = defineConfig({
      checks: [
        {
          id: CheckIdSchema.make('nothing'),
          run: () => {
            return Effect.succeed([]);
          },
        },
      ],
      layout: {
        shared: ['libs/*'],
      },
    });

    expectTypeOf(config.checks).toEqualTypeOf<readonly ConfigEntryInput[]>();
  });
});
