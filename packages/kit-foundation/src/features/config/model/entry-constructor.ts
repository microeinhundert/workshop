import { Array, Function, Option, Predicate, Result, Schema } from 'effect';

/**
 * Resolves a path an entry's options name to an absolute one, as the configuration file that writes the entry reads it:
 * for each side of an overridden entry, the extended configuration's and the local one's.
 */
export interface LooseningResolvers {
  readonly central: (file: string) => string;
  readonly local: (file: string) => string;
}

/**
 * Resolvers that leave a path as written, for a comparison that has no folders to resolve against.
 */
const WRITTEN_PATHS: LooseningResolvers = {
  central: Function.identity,
  local: Function.identity,
};

/**
 * How a constructor is defined, as far as the configuration's loading needs it, typed by its options and its ids.
 */
export interface EntryConstructorDefinition<Options, Name extends string = string, Id extends string = string> {
  /**
   * Makes an entry with its default options part of every configuration under this id; none for a constructor that
   * runs only where an entry names it.
   */
  readonly defaultId?: Id;
  /**
   * Names each way the local options loosen the central ones (narrower allows are fine, wider ones are not). Without
   * it, a local entry must keep the central options unchanged, since nothing can tell a change that tightens from one
   * that loosens. The resolvers read a path as the configuration file that writes it does, which a comparison of paths
   * needs: the same text in two folders names two files.
   */
  readonly loosenings?: (central: Options, local: Options, resolvers: LooseningResolvers) => readonly string[];
  /**
   * What an entry's `use` names the constructor by.
   */
  readonly name: Name;
  /**
   * The Schema of the constructor's options, whose defaults an entry without options gets.
   */
  readonly options: Schema.Decoder<Options>;
}

/**
 * The generic part of a constructor, as the configuration's loading uses it. A tool specialises it with what its own
 * entries need (a fail mode, a timeout, the rule it builds).
 */
export interface EntryConstructor<Options, Name extends string = string, Id extends string = string> {
  /**
   * Decodes an entry's written options, refusing a key the Schema does not name, so a misspelt option fails the
   * configuration instead of leaving the entry looser than written; the failure names the field.
   */
  readonly decodeOptions: (options: Schema.Json) => Result.Result<Options, Schema.SchemaError>;
  /**
   * The id of the definition's default entry, as an `Option`.
   */
  readonly defaultId: Option.Option<Id>;
  /**
   * The name of the definition.
   */
  readonly name: Name;
  /**
   * The Schema of the definition's options.
   */
  readonly options: Schema.Decoder<Options>;
  /**
   * Decodes the options of an extended configuration's entry and of the entry that overrides it, and names each way
   * the second loosens the first; none when it only tightens it. Without resolvers, a path is compared as written.
   */
  readonly requireLoosenings: (central: Schema.Json, local: Schema.Json, resolvers?: LooseningResolvers) => Result.Result<readonly string[], Schema.SchemaError>;
}

/**
 * Tells options written the same way apart from options written differently.
 */
const sameOptions = Schema.toEquivalence(Schema.Json);

/**
 * What a constructor without its own `loosenings` reports for changed options.
 */
const CHANGED_OPTIONS = ['changes options its constructor cannot compare; keep them as the extended configuration has them'];

/**
 * The loosenings of options a constructor cannot compare: none when they are written the same way, else one.
 */
const unchangedOptions = (central: Schema.Json, local: Schema.Json) => {
  if (sameOptions(central, local)) {
    return Array.empty<string>();
  }

  return CHANGED_OPTIONS;
};

/**
 * Builds the generic part of a constructor from its definition.
 */
export const entryConstructor = <Options, const Name extends string, Id extends string>(definition: EntryConstructorDefinition<Options, Name, Id>): EntryConstructor<Options, Name, Id> => {
  const decodeOptions = Schema.decodeUnknownResult(definition.options, {
    onExcessProperty: 'error',
  });

  const { loosenings } = definition;

  return {
    decodeOptions,
    defaultId: Option.fromUndefinedOr(definition.defaultId),
    name: definition.name,
    options: definition.options,
    requireLoosenings: (central, local, resolvers = WRITTEN_PATHS) => {
      if (Predicate.isUndefined(loosenings)) {
        return Result.succeed(unchangedOptions(central, local));
      }

      return Result.map(Result.all([decodeOptions(central), decodeOptions(local)]), ([centralOptions, localOptions]) => {
        return loosenings(centralOptions, localOptions, resolvers);
      });
    },
  };
};

/**
 * The problem of an entry whose options do not decode, naming the entry (by its id) and, through the Schema's message,
 * the field.
 */
export const undecodableOptions = (entry: string, error: Schema.SchemaError) => {
  return `the options of ${entry} do not decode (${error.message})`;
};
