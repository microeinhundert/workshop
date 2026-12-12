import { Array, Effect, Function, Option, Path, pipe, Predicate, Record, type Schema, String } from 'effect';

import type { LooseningResolvers } from '#src/features/config/model/entry-constructor.ts';

/**
 * The prefixes that make a path relative to the configuration file that declares it.
 */
const CONFIG_RELATIVE_PREFIXES = ['./', '../'];

/**
 * Whether a path starts with `./` or `../`, so it is relative to the folder of the configuration file that declares it.
 */
export const isConfigRelative = (file: string): boolean => {
  return Array.some(CONFIG_RELATIVE_PREFIXES, (prefix) => {
    return pipe(file, String.startsWith(prefix));
  });
};

/**
 * Where a declared path starts from: the folder of the configuration file that declares it (none for an entry built
 * alone), and the folder a path with no rule of its own starts from, which also stands in for a missing configuration
 * folder.
 */
export interface PathBase {
  readonly configFolder: Option.Option<string>;
  readonly fallback: string;
}

/**
 * The absolute path a configuration declares: one that starts with `./` or `../` resolves against the folder of the
 * configuration file that declares it (a central configuration's own folder, not the local one's), an absolute path
 * stays, and any other resolves against the fallback folder.
 */
export const resolveDeclaredPath = Effect.fnUntraced(function* (file: string, base: PathBase) {
  const path = yield* Path.Path;

  if (isConfigRelative(file)) {
    return path.resolve(Option.getOrElse(base.configFolder, Function.constant(base.fallback)), file);
  }

  return path.resolve(base.fallback, file);
});

/**
 * Whether a JSON value is an array.
 */
const isJsonArray = (json: Schema.Json): json is Schema.JsonArray => {
  return Array.isArray(json);
};

/**
 * Whether a JSON value is an object; `Predicate.isObject` leaves arrays out.
 */
const isJsonObject = (json: Schema.Json): json is Schema.JsonObject => {
  return Predicate.isObject(json);
};

/**
 * Every path in a JSON value that starts with `./` or `../`, at any depth.
 */
const relativeFiles = (value: Schema.Json): readonly string[] => {
  if (Predicate.isString(value)) {
    return Array.filter([value], isConfigRelative);
  }

  if (isJsonArray(value)) {
    return Array.flatMap(value, relativeFiles);
  }

  if (isJsonObject(value)) {
    return Array.flatMap(Record.values(value), relativeFiles);
  }

  return [];
};

/**
 * Every path in an entry's options that starts with `./` or `../`; none for an entry without options.
 */
const optionFiles = (options: Schema.Json | undefined): readonly string[] => {
  if (Predicate.isUndefined(options)) {
    return [];
  }

  return relativeFiles(options);
};

/**
 * Whether two folders are the same folder, as the loader names them.
 */
const sameFolderName = (central: string, local: string) => {
  return central === local;
};

/**
 * The folders of the configuration files that declare an overridden entry: the extended one's and the local one's,
 * each none when the loader does not know it.
 */
export interface DeclaringFolders {
  readonly central: Option.Option<string>;
  readonly local: Option.Option<string>;
}

/**
 * The options of an overridden entry: the extended configuration's and the local one's.
 */
export interface OverriddenOptions {
  readonly central: Schema.Json | undefined;
  readonly local: Schema.Json | undefined;
}

/**
 * Each way a local entry loosens the extended configuration's entry by repeating one of its `./` or `../` paths: the
 * local entry's paths resolve against the local configuration's folder, so the same text reads another file, which the
 * options alone cannot show. A path the extended entry does not name is left to the constructor's own comparison.
 */
export const relativeFileLoosenings = (options: OverriddenOptions, folders: DeclaringFolders): readonly string[] => {
  const sameFolder = Option.getOrElse(Option.zipWith(folders.central, folders.local, sameFolderName), Function.constTrue);

  if (sameFolder) {
    return [];
  }

  const repeated = Array.intersection(Array.dedupe(optionFiles(options.local)), optionFiles(options.central));

  return Array.map(repeated, (file) => {
    return `reads ${file} from its own folder, not from the folder of the configuration it extends; write the path absolute, or leave the entry to the extended configuration`;
  });
};

/**
 * The folder every path resolves against when a comparison needs no real root: both sides of an overridden entry share
 * it, so only the folders of their configuration files tell their paths apart.
 */
const COMPARISON_ROOT = '/';

/**
 * Resolvers for the paths of an overridden entry: each side resolves a `./` or `../` path against the folder of the
 * configuration file that writes it (the comparison root where the loader does not know it), and any other path against
 * the comparison root.
 */
export const looseningResolvers = Effect.fnUntraced(function* (folders: DeclaringFolders) {
  const path = yield* Path.Path;

  /**
   * Resolves the paths of one side, from the folder of its configuration file.
   */
  const resolver = (folder: Option.Option<string>) => {
    return (file: string) => {
      if (isConfigRelative(file)) {
        return path.resolve(Option.getOrElse(folder, Function.constant(COMPARISON_ROOT)), file);
      }

      return path.resolve(COMPARISON_ROOT, file);
    };
  };

  const resolvers: LooseningResolvers = {
    central: resolver(folders.central),
    local: resolver(folders.local),
  };

  return resolvers;
});
