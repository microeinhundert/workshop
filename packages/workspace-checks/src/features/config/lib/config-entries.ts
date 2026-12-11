import { type ConfigFile, type ConfigInvalid, invalidConfig, loosenedConfig, mergeEntries, overriddenEntries, relativeFileLoosenings, requireConstructor, requireUniqueIds, undecodableOptions } from '@microeinhundert/kit-foundation';
import { Array, Effect, Function, Option, Path, Result, type Schema } from 'effect';

import type { Check, CheckId } from '#src/features/check/model/check.ts';
import { withEntryText } from '#src/features/check/model/entry-text.ts';
import { HINT_PLACEHOLDERS, unknownPlaceholders } from '#src/features/check/model/hint-placeholders.ts';
import type { CheckBuildEntry, CheckConstructor } from '#src/features/config/model/check-constructor.ts';
import type { ConfiguredEntry } from '#src/features/config/model/configured-entry.ts';
import { type CheckEntry, type ConfigEntry, isCheckEntry } from '#src/features/config/model/workspace-checks-config.ts';
import { WORKSPACE_CHECKS_TOOL } from '#src/features/config/model/workspace-checks-tool.ts';

/**
 * The problem of a Check id listed twice in one file: an id names one entry of a file, and replacing an entry by its id
 * is what a configuration that `extend`s another does, where it may only tighten.
 */
const repeatedCheckId = (id: CheckId) => {
  return `the Check id ${id} is listed twice; an id names one entry of a file, so remove one of them or give it an id of its own`;
};

/**
 * A configuration entry with the absolute path of the file of the `extend` chain that writes it, which a failure of the
 * entry names.
 */
export interface SourcedEntry {
  readonly entry: ConfigEntry;
  readonly file: string;
  readonly id: CheckId;
}

/**
 * The entries of one configuration file, with each id listed once, each with the file's path.
 */
export const uniqueEntries = (file: ConfigFile, entries: readonly ConfigEntry[]) => {
  return Effect.fromResult(requireUniqueIds(entries, repeatedCheckId)).pipe(
    Effect.mapBoth({
      onFailure: (problem) => {
        return invalidConfig(WORKSPACE_CHECKS_TOOL, file, problem);
      },
      onSuccess: Array.map((entry): SourcedEntry => {
        return {
          entry,
          file: file.path,
          id: entry.id,
        };
      }),
    }),
  );
};

/**
 * The constructor an entry names, or the configuration's failure.
 */
const entryConstructor = (constructors: readonly CheckConstructor[], file: ConfigFile, entry: CheckEntry) => {
  return Effect.fromResult(requireConstructor(WORKSPACE_CHECKS_TOOL, constructors, entry)).pipe(
    Effect.mapError((problem) => {
      return invalidConfig(WORKSPACE_CHECKS_TOOL, file, problem);
    }),
  );
};

/**
 * A local entry that overrides the extended configuration's entry with its id.
 */
interface OverridingPair {
  readonly central: SourcedEntry;
  readonly local: SourcedEntry;
}

/**
 * Each way a local entry loosens the extended configuration's entry with its id, each naming the Check: the
 * constructor's `loosenings`, and a `./` or `../` path of the central entry the local one repeats from another folder
 * (`relativeFileLoosenings`).
 */
const entryLoosenings = Effect.fn('entryLoosenings')(function* (constructors: readonly CheckConstructor[], file: ConfigFile, pair: OverridingPair) {
  const path = yield* Path.Path;
  const { entry: central } = pair.central;
  const { entry: local } = pair.local;

  if (!isCheckEntry(central) || !isCheckEntry(local) || central.use !== local.use) {
    return [`Check ${central.id} is replaced instead of tightened: only an entry of the same constructor may override it, changing its options`];
  }

  const constructor = yield* entryConstructor(constructors, file, central);

  const loosenings = yield* Effect.fromResult(constructor.requireLoosenings(central.options ?? {}, local.options ?? {})).pipe(
    Effect.mapError((error) => {
      return invalidConfig(WORKSPACE_CHECKS_TOOL, file, undecodableOptions(central.id, error));
    }),
  );

  const relative = relativeFileLoosenings(
    {
      central: central.options,
      local: local.options,
    },
    {
      central: Option.some(path.dirname(pair.central.file)),
      local: Option.some(path.dirname(pair.local.file)),
    },
  );

  return Array.map([...loosenings, ...relative], (loosening) => {
    return `Check ${central.id} ${loosening}`;
  });
});

/**
 * The entries of a configuration once the configuration it extends, whose entries are given, is applied: fails with
 * `ConfigLoosened`, listing every loosening, when a local entry loosens one of the extended configuration's Checks.
 */
export const extendEntries = Effect.fn('extendEntries')(function* (constructors: readonly CheckConstructor[], file: ConfigFile, entries: { readonly central: readonly SourcedEntry[]; readonly local: readonly SourcedEntry[] }) {
  const loosenings = yield* Effect.forEach(
    overriddenEntries(entries.central, entries.local),
    (pair) => {
      return entryLoosenings(constructors, file, pair);
    },
    {
      concurrency: 1,
    },
  ).pipe(Effect.map(Array.flatten));

  if (Array.isReadonlyArrayNonEmpty(loosenings)) {
    return yield* loosenedConfig(WORKSPACE_CHECKS_TOOL, file, loosenings);
  }

  return mergeEntries(entries.central, entries.local);
});

/**
 * The entries of the root of an `extend` chain with the Checks that are on by default: for each constructor with a
 * `defaultId` that no entry uses, an entry with its default options. A configuration changes one with an entry of its
 * own that uses the constructor.
 */
export const withDefaultEntries = (constructors: readonly CheckConstructor[], entries: readonly ConfigEntry[]): readonly ConfigEntry[] => {
  const used = Array.filterMap(entries, (entry) => {
    if (!isCheckEntry(entry)) {
      return Result.failVoid;
    }

    return Result.succeed(entry.use);
  });

  const defaults = Array.filterMap(constructors, (constructor) => {
    if (Array.contains(used, constructor.name)) {
      return Result.failVoid;
    }

    return Result.fromOption(
      Option.map(constructor.defaultId, (id): CheckEntry => {
        return {
          id,
          use: constructor.name,
        };
      }),
      Function.constVoid,
    );
  });

  return Array.appendAll(entries, defaults);
};

/**
 * The names a hint makes of its placeholders, as `{name}`, joined.
 */
const bracedNames = (names: readonly string[]) => {
  return Array.join(
    Array.map(names, (name) => {
      return `{${name}}`;
    }),
    ', ',
  );
};

/**
 * Nothing when the entry's `hint` names only placeholders a Violation fills (`HINT_PLACEHOLDERS`); the configuration's
 * failure, naming the entry, the unknown placeholders and the known ones, otherwise.
 */
const requireKnownPlaceholders = (file: ConfigFile, entry: CheckEntry) => {
  const unknown = unknownPlaceholders(entry.hint ?? '');

  if (!Array.isReadonlyArrayNonEmpty(unknown)) {
    return Effect.void;
  }

  return Effect.fail(invalidConfig(WORKSPACE_CHECKS_TOOL, file, `the hint of ${entry.id} names ${bracedNames(unknown)}, which ${entry.use} does not fill (it fills ${bracedNames(HINT_PLACEHOLDERS)})`));
};

/**
 * The configuration's failure for an entry whose options do not decode.
 */
const undecodableIn = (file: ConfigFile, entry: CheckEntry) => {
  return Effect.mapError((error: Schema.SchemaError) => {
    return invalidConfig(WORKSPACE_CHECKS_TOOL, file, undecodableOptions(entry.id, error));
  });
};

/**
 * The entry a constructor builds its Check for: its id, and the folder of the configuration file that writes it, which
 * its `./` and `../` paths start from.
 */
const checkBuildEntry = Effect.fnUntraced(function* (file: ConfigFile, entry: CheckEntry) {
  const path = yield* Path.Path;

  const built: CheckBuildEntry = {
    configFolder: path.dirname(file.path),
    id: entry.id,
  };

  return built;
});

/**
 * The Check an entry configures: a Check written in code as it is, an entry's built by its constructor, its `./` and
 * `../` paths starting from the folder of the file that writes it, with the entry's `hint` and `ruleDoc` applied; the
 * configuration's failure when the constructor is unknown, the hint names a placeholder no Violation fills or the
 * options do not decode.
 */
const entryCheck = Effect.fn('entryCheck')(function* (constructors: readonly CheckConstructor[], file: ConfigFile, entry: ConfigEntry) {
  if (!isCheckEntry(entry)) {
    const written: ConfiguredCheck = {
      check: entry,
      entry: {
        id: entry.id,
      },
    };

    return written;
  }

  const constructor = yield* entryConstructor(constructors, file, entry);

  yield* requireKnownPlaceholders(file, entry);

  const built = yield* checkBuildEntry(file, entry);
  const check = yield* Effect.fromResult(constructor.requireCheck(entry.options ?? {}, built)).pipe(undecodableIn(file, entry));
  const options = yield* Effect.fromResult(constructor.requireOptions(entry.options ?? {})).pipe(undecodableIn(file, entry));

  const configured: ConfiguredCheck = {
    check: withEntryText(check, entry),
    entry: {
      id: entry.id,
      options,
      use: entry.use,
    },
  };

  return configured;
});

/**
 * A Check a configuration's entry configures, with the entry as the configuration runs it.
 */
export interface ConfiguredCheck {
  readonly check: Check;
  readonly entry: ConfiguredEntry;
}

/**
 * The Checks a configuration's entries configure, each with its entry, in their order; an entry that cannot be built
 * fails naming the file that writes it, with the given files of the `extend` chain.
 */
export const entryChecks = (constructors: readonly CheckConstructor[], files: readonly string[], entries: readonly SourcedEntry[]) => {
  return Effect.forEach(
    entries,
    (sourced): Effect.Effect<ConfiguredCheck, ConfigInvalid, Path.Path> => {
      return entryCheck(
        constructors,
        {
          files,
          path: sourced.file,
        },
        sourced.entry,
      );
    },
    {
      concurrency: 1,
    },
  );
};
