import { assert, describe, expectTypeOf, it } from '@effect/vitest';

import { type ConfigInput, defineConfig, type PolicyEntryInput } from '#src/features/config/model/define-config.ts';

/**
 * The options an entry that uses `new-file` writes, as `defineConfig` types them.
 */
type NewFileOptions = NonNullable<
  Extract<
    PolicyEntryInput,
    {
      readonly use: 'new-file';
    }
  >['options']
>;

/**
 * Configurations the type check must refuse, never built: an option of the wrong shape and a `use` no constructor has.
 */
export const mistakes = (): readonly ConfigInput[] => {
  return [
    defineConfig({
      policies: [
        // @ts-expect-error A formatter's `run` is a program and its arguments, not one line of text.
        {
          id: 'format-on-edit',
          options: {
            formatters: [
              {
                glob: '**/*.md',
                run: 'prettier --write {file}',
              },
            ],
          },
          use: 'format-on-edit',
        },
      ],
    }),
    defineConfig({
      policies: [
        // @ts-expect-error `timestampWithinMinutes` is a number of minutes.
        {
          id: 'new-file',
          options: {
            glob: 'db/migrate/*.rb',
            nameRegex: '^(\\d{14})_',
            timestampWithinMinutes: '15',
          },
          use: 'new-file',
        },
      ],
    }),
    defineConfig({
      policies: [
        {
          id: 'unknown',
          // @ts-expect-error No constructor is named `no-such-policy`.
          use: 'no-such-policy',
        },
      ],
    }),
  ];
};

describe('defineConfig', () => {
  it('types the options of an entry by the options Schema of the constructor its use names, as written', () => {
    const config = defineConfig({
      permissions: {
        deny: ['Bash(git push --force*)'],
      },
      policies: [
        {
          id: 'stamped-migration',
          options: {
            glob: 'db/migrate/*.rb',
            nameRegex: '^(\\d{14})_',
          },
          use: 'new-file',
        },
        {
          id: 'keep-awake',
          use: 'keep-awake',
        },
      ],
    });

    expectTypeOf<NewFileOptions['timestampWithinMinutes']>().toEqualTypeOf<number | undefined>();

    assert.lengthOf(config.policies, 2);
  });
});
