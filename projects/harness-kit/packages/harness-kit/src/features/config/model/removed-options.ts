import { undecodableOptions } from '@microeinhundert/kit-foundation';
import { Array, Function, Option, pipe, Predicate, type Schema } from 'effect';

import type { PolicyEntry } from '#src/features/config/model/harness-config.ts';

/**
 * The page of the docs that says what replaces what a major version removed.
 */
const MIGRATION_PAGE = 'https://microeinhundert.com/harness-kit/docs/operate/migrating';

/**
 * An option a major version removed from a constructor.
 */
interface RemovedOption {
  /**
   * The anchor of the migration page's section that says what replaces it.
   */
  readonly anchor: string;
  /**
   * The keys that lead to it in the options.
   */
  readonly path: readonly [string, ...string[]];
  /**
   * The heading of that section.
   */
  readonly section: string;
  /**
   * The constructor that had it.
   */
  readonly use: string;
  /**
   * The version that removed it.
   */
  readonly version: string;
}

/**
 * The options that major versions removed. An entry that still names one is refused with where the migration page says
 * what replaces it, instead of as an unknown key.
 */
const REMOVED_OPTIONS: readonly RemovedOption[] = [
  {
    anchor: 'from-2x-to-30',
    path: ['output', 'dedupe'],
    section: 'From 2.x to 3.0',
    use: 'stop-command',
    version: '3.0',
  },
];

/**
 * Whether written options hold a value at the given keys.
 */
const holdsPath = (options: Schema.Json, path: RemovedOption['path']) => {
  return pipe(
    path,
    Array.reduce(Option.some<unknown>(options), (value, key) => {
      return pipe(
        value,
        Option.filter(Predicate.hasProperty(key)),
        Option.map((holder) => {
          return holder[key];
        }),
      );
    }),
    Option.isSome,
  );
};

/**
 * The problem of an entry whose options do not decode, for `invalidConfig`: the removed option they still name with
 * where its replacement is documented, else what the Schema says.
 */
export const optionsProblem = ({ id, options = {}, use }: PolicyEntry, error: Schema.SchemaError) => {
  return pipe(
    REMOVED_OPTIONS,
    Array.findFirst((removed) => {
      return removed.use === use && holdsPath(options, removed.path);
    }),
    Option.match({
      onNone: Function.constant(undecodableOptions(id, error)),
      onSome: ({ anchor, path, section, version }) => {
        return `the options of ${id} name \`${Array.join(path, '.')}\`, which harness-kit ${version} removed from ${use}; "${section}" says what replaces it (${MIGRATION_PAGE}#${anchor})`;
      },
    }),
  );
};
