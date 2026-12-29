// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { entryConstructor, type LooseningResolvers } from '@microeinhundert/kit-foundation';
import { Option, Result, Schema } from 'effect';

import { type Check, type CheckId, CheckIdSchema } from '#src/features/check/model/check.ts';
import { type CheckConstructorName, CheckConstructorNameSchema } from '#src/features/config/model/workspace-checks-config.ts';

/**
 * What a constructor's `make` learns of the entry it builds a Check for.
 */
export interface ConstructedCheckEntry {
  /**
   * The folder of the configuration file that writes the entry (none for a Check
   * built alone), which its `./` and `../` paths start from (`resolveDeclaredPath`).
   */
  readonly configFolder: Option.Option<string>;
  /**
   * The entry's id, which the Check carries.
   */
  readonly id: CheckId;
}

/**
 * The entry `requireCheck` builds a Check for: the id is the constructor's name when
 * none is given, as in a test of the Check alone, and the configuration's folder none.
 */
export interface CheckBuildEntry {
  readonly configFolder?: string;
  readonly id?: CheckId;
}

/**
 * How a constructor is defined, typed by its options as decoded and as an entry writes them.
 */
export interface CheckConstructorDefinition<Options, Name extends string, Encoded> {
  /**
   * Makes an entry with the default options part of every configuration under
   * this id; none for a constructor that runs only where an entry names it.
   */
  readonly defaultId?: CheckId;
  /**
   * Names each way the local options loosen the central ones. Without it, a local entry must keep the central options
   * unchanged, since nothing can tell a change that tightens from one that loosens. The resolvers read a path as the
   * configuration file that writes it does: the same text in two folders names two files.
   */
  readonly loosenings?: (central: Options, local: Options, resolvers: LooseningResolvers) => readonly string[];
  /**
   * Builds the Check from decoded options and the entry it is built for.
   */
  readonly make: (options: Options, entry: ConstructedCheckEntry) => Check;
  /**
   * What an entry's `use` names the constructor by.
   */
  readonly name: Name;
  /**
   * The Schema of its options, whose encoded side is the options as an
   * entry writes them and whose defaults an entry without options gets.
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
   * Decodes an entry's written options and builds its Check for the given entry ({@link CheckBuildEntry}): under its
   * id, the constructor's name when none is given, as in a test of the Check alone, with its `./` and `../` paths
   * starting from its configuration's folder, the repository root when none is given.
   */
  readonly requireCheck: (options: Schema.Json, entry?: CheckBuildEntry) => Result.Result<Check, Schema.SchemaError>;
  /**
   * Decodes the options of an extended configuration's entry and of the entry that overrides it, and names each way the
   * second loosens the first; none when it only tightens it. Without resolvers, a path is compared as written.
   */
  readonly requireLoosenings: (central: Schema.Json, local: Schema.Json, resolvers?: LooseningResolvers) => Result.Result<readonly string[], Schema.SchemaError>;
  /**
   * Decodes an entry's written options and encodes them again, as an entry would write them with every default its
   * options Schema applies: what `workspace-checks explain` prints of an entry.
   */
  readonly requireOptions: (options: Schema.Json) => Result.Result<unknown, Schema.SchemaError>;
}

/**
 * Builds a constructor the configuration loader can use from its typed definition: the generic
 * part (its name, options, default id, option decoding and loosenings) from `entryConstructor`
 * of `@microeinhundert/kit-foundation`, and the Check it builds for an entry.
 */
export const checkConstructor = <const Name extends string, Options, Encoded>(definition: CheckConstructorDefinition<Options, Name, Encoded>): CheckConstructor<Name, Encoded> => {
  const generic = entryConstructor<Options, Name, CheckId>(definition);
  const encodeOptions = Schema.encodeUnknownResult(definition.options);

  return {
    defaultId: generic.defaultId,
    name: CheckConstructorNameSchema.make(definition.name),
    options: definition.options,
    requireCheck: (options, entry = {}) => {
      const id = entry.id ?? CheckIdSchema.make(definition.name);

      return Result.map(generic.decodeOptions(options), (decoded) => {
        const check: Check = {
          ...definition.make(decoded, {
            configFolder: Option.fromUndefinedOr(entry.configFolder),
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
