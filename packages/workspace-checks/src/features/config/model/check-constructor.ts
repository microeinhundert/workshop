import { entryConstructor } from '@microeinhundert/kit-foundation';
import { type Option, Result, Schema } from 'effect';

import { type Check, type CheckId, CheckIdSchema } from '#src/features/check/model/check.ts';
import { type CheckConstructorName, CheckConstructorNameSchema } from '#src/features/config/model/workspace-checks-config.ts';

/**
 * What a constructor's `make` learns of the entry it builds a Check for.
 */
export interface ConstructedCheckEntry {
  /**
   * The entry's id, which the Check carries.
   */
  readonly id: CheckId;
}

/**
 * How a constructor is defined, typed by its options as decoded and as an entry writes them.
 */
export interface CheckConstructorDefinition<Options, Name extends string, Encoded> {
  /**
   * Makes an entry with the default options part of every configuration under this id; none for a constructor that
   * runs only where an entry names it.
   */
  readonly defaultId?: CheckId;
  /**
   * Names each way the local options loosen the central ones. Without it, a local entry must keep the central options
   * unchanged, since nothing can tell a change that tightens from one that loosens.
   */
  readonly loosenings?: (central: Options, local: Options) => readonly string[];
  /**
   * Builds the Check from decoded options and the entry it is built for.
   */
  readonly make: (options: Options, entry: ConstructedCheckEntry) => Check;
  /**
   * What an entry's `use` names the constructor by.
   */
  readonly name: Name;
  /**
   * The Schema of its options, whose encoded side is the options as an entry writes them and whose defaults an entry
   * without options gets.
   */
  readonly options: Schema.Codec<Options, Encoded>;
}

/**
 * The key of the types a constructor carries, which no value holds.
 */
declare const CheckEntryType: unique symbol;

/**
 * A Check constructor, as the configuration loader uses it. It carries, as types only, the name an entry gives it and
 * its options as an entry writes them, which `defineConfig` types the entries by.
 *
 * Build one with {@link checkConstructor}.
 */
export interface CheckConstructor<Name extends string = string, Encoded = unknown> {
  readonly [CheckEntryType]?: {
    readonly name: Name;
    readonly options: Encoded;
  };
  /**
   * The id of the entry with the default options that every configuration holds, as an `Option`.
   */
  readonly defaultId: Option.Option<CheckId>;
  /**
   * What an entry's `use` names it by.
   */
  readonly name: CheckConstructorName;
  /**
   * The Schema of its options.
   */
  readonly options: Schema.Top;
  /**
   * Decodes an entry's written options and builds its Check under the given id, the constructor's name when none is
   * given, as in a test of the Check alone.
   */
  readonly requireCheck: (options: Schema.Json, id?: CheckId) => Result.Result<Check, Schema.SchemaError>;
  /**
   * Decodes the options of an extended configuration's entry and of the entry that overrides it, and names each way the
   * second loosens the first; none when it only tightens it.
   */
  readonly requireLoosenings: (central: Schema.Json, local: Schema.Json) => Result.Result<readonly string[], Schema.SchemaError>;
  /**
   * Decodes an entry's written options and encodes them again, as an entry would write them with every default its
   * options Schema applies: what `workspace-checks explain` prints of an entry.
   */
  readonly requireOptions: (options: Schema.Json) => Result.Result<unknown, Schema.SchemaError>;
}

/**
 * Builds a constructor the configuration loader can use from its typed definition: the generic part (its name, options,
 * default id, option decoding and loosenings) from `entryConstructor` of `@microeinhundert/kit-foundation`, and the
 * Check it builds for an entry.
 */
export const checkConstructor = <const Name extends string, Options, Encoded>(definition: CheckConstructorDefinition<Options, Name, Encoded>): CheckConstructor<Name, Encoded> => {
  const generic = entryConstructor<Options, Name, CheckId>(definition);
  const encodeOptions = Schema.encodeUnknownResult(definition.options);

  return {
    defaultId: generic.defaultId,
    name: CheckConstructorNameSchema.make(definition.name),
    options: definition.options,
    requireCheck: (options, id = CheckIdSchema.make(definition.name)) => {
      return Result.map(generic.decodeOptions(options), (decoded) => {
        const check: Check = {
          ...definition.make(decoded, {
            id,
          }),
          id,
        };

        return check;
      });
    },
    requireLoosenings: generic.requireLoosenings,
    requireOptions: (options) => {
      return Result.flatMap(generic.decodeOptions(options), encodeOptions);
    },
  };
};
