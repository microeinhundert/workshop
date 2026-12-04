import { Array, Duration, Effect, Function, Option, pipe, Predicate, Record, Result, Struct } from 'effect';

import { hintPlaceholders, withEntryText } from '#src/features/config/lib/entry-text.ts';
import { type DeclaringFolders, relativeFileLoosenings } from '#src/features/config/lib/relative-file-loosenings.ts';
import { mergeEntries, overriddenEntries, overrideLoosenings, type PolicySettings, requireUniqueIds, scopeLoosenings, settingLoosenings } from '#src/features/config/model/config-extension.ts';
import { ConfigLoosened } from '#src/features/config/model/config-failures.ts';
import { type ConfigFile, invalidConfig } from '#src/features/config/model/config-file.ts';
import { type ConfigEntry, isPolicyEntry, type PolicyEntry } from '#src/features/config/model/harness-config.ts';
import { unknownPlaceholders } from '#src/features/config/model/hint-placeholders.ts';
import type { ConstructorServices, PolicyConstructor, RuleEntry } from '#src/features/config/model/policy-constructor.ts';
import type { ConfiguredPolicy } from '#src/features/project/model/policy-root.ts';
import { requireKinds } from '#src/features/project/model/project-kinds.ts';
import type { ProjectSettings } from '#src/features/project/model/project-settings.ts';
import { requireScope, type Stacks } from '#src/features/project/model/stacks.ts';

/**
 * The constructor an entry names, or why there is none.
 */
const requireConstructor = (constructors: readonly PolicyConstructor[], entry: PolicyEntry): Result.Result<PolicyConstructor, string> => {
  const names = Array.map(constructors, (constructor) => {
    return constructor.name;
  });

  return Result.fromOption(
    Array.findFirst(constructors, (constructor) => {
      return constructor.name === entry.use;
    }),
    () => {
      return `the entry ${entry.id} uses ${entry.use}, which is not a Policy constructor of harness-kit (it has ${pipe(names, Array.join(', '), Option.liftPredicate(Predicate.isTruthy), Option.getOrElse(Function.constant('none')))})`;
    },
  );
};

/**
 * The constructor an entry names, or the configuration's failure.
 */
const entryConstructor = (constructors: readonly PolicyConstructor[], file: ConfigFile, entry: PolicyEntry) => {
  return Effect.fromResult(requireConstructor(constructors, entry)).pipe(
    Effect.mapError((problem) => {
      return invalidConfig(file, problem);
    }),
  );
};

/**
 * The fail mode and timeout an entry gives its Policy: its own, else the constructor's.
 */
const entrySettings = (constructor: PolicyConstructor, entry: PolicyEntry): PolicySettings => {
  return {
    failMode: entry.failMode ?? constructor.failMode,
    timeout: pipe(
      Option.fromUndefinedOr(entry.timeoutMillis),
      Option.map(Duration.millis),
      Option.getOrElse(() => {
        return constructor.timeoutFor(entry.options ?? {});
      }),
    ),
  };
};

/**
 * A local entry that overrides the extended configuration's entry with its id, and the folders of the files that
 * declare each.
 */
interface OverridingPair {
  readonly central: ConfigEntry;
  readonly folders: DeclaringFolders;
  readonly local: ConfigEntry;
}

/**
 * Each way a local entry loosens the extended configuration's entry with its id, each naming the Policy.
 */
const entryLoosenings = Effect.fn('entryLoosenings')(function* (constructors: readonly PolicyConstructor[], file: ConfigFile, pair: OverridingPair) {
  const { central, folders, local } = pair;

  if (!isPolicyEntry(central) || !isPolicyEntry(local) || central.use !== local.use) {
    return [`Policy ${central.id} is replaced instead of tightened: only an entry of the same constructor may override it, changing its options, fail mode or timeout`];
  }

  const constructor = yield* entryConstructor(constructors, file, central);

  const options = yield* Effect.fromResult(constructor.requireLoosenings(central.options ?? {}, local.options ?? {})).pipe(
    Effect.mapError((error) => {
      return invalidConfig(file, `the options of ${central.id} do not decode (${error.message})`);
    }),
  );

  return Array.map(
    [
      ...settingLoosenings(entrySettings(constructor, central), entrySettings(constructor, local)),
      ...scopeLoosenings(central, local),
      ...overrideLoosenings(central.override, local.override),
      ...options,
      ...relativeFileLoosenings(
        {
          central: central.options,
          local: local.options,
        },
        folders,
      ),
    ],
    (loosening) => {
      return `Policy ${central.id} ${loosening}`;
    },
  );
});

/**
 * The entries of the extended configuration and of the local one, with the folder of the file that declares each.
 */
interface ExtendedEntries {
  readonly central: readonly ConfigEntry[];
  readonly folders: {
    readonly central: EntryFolders;
    readonly local: EntryFolders;
  };
  readonly local: readonly ConfigEntry[];
}

/**
 * The entries of a configuration once the configuration it extends, whose entries are given, is applied: fails with
 * `ConfigLoosened`, listing every loosening, when a local entry loosens one of the extended configuration's Policies.
 */
export const extendEntries = Effect.fn('extendEntries')(function* (constructors: readonly PolicyConstructor[], file: ConfigFile, entries: ExtendedEntries) {
  const loosenings = yield* Effect.forEach(
    overriddenEntries(entries.central, entries.local),
    (pair) => {
      return entryLoosenings(constructors, file, {
        ...pair,
        folders: {
          central: Record.get(entries.folders.central, pair.central.id),
          local: Record.get(entries.folders.local, pair.local.id),
        },
      });
    },
    {
      concurrency: 1,
    },
  ).pipe(Effect.map(Array.flatten));

  if (Array.isReadonlyArrayNonEmpty(loosenings)) {
    return yield* ConfigLoosened.make({
      files: file.files,
      fix: `Remove those changes from ${file.path}: a configuration that extends another one may only add Policies, narrow their allows, close their fail modes and lengthen their timeouts. Loosen a Policy in the extended configuration itself.`,
      message: `The harness configuration ${file.path} loosens the configuration it extends: ${Array.join(loosenings, '; ')}.`,
    });
  }

  return mergeEntries(entries.central, entries.local);
});

/**
 * The entries of one configuration file, with each id listed once.
 */
export const uniqueEntries = (file: ConfigFile, entries: readonly ConfigEntry[]) => {
  return Effect.fromResult(requireUniqueIds(entries)).pipe(
    Effect.mapError((problem) => {
      return invalidConfig(file, problem);
    }),
  );
};

/**
 * Where an entry's Policy runs, from its `stack` or `whenFile` and the configuration's stacks, or the configuration's
 * failure.
 */
const entryScope = (file: ConfigFile, stacks: Stacks, entry: ConfigEntry) => {
  return Effect.fromResult(requireScope(stacks, entry)).pipe(
    Effect.mapError((problem) => {
      return invalidConfig(file, `the entry ${entry.id} cannot run anywhere: ${problem}`);
    }),
  );
};

/**
 * The kinds of project an entry's `projectKind` names, or the configuration's failure when the project catalog written
 * in the configuration does not define one of them.
 */
const entryKinds = (file: ConfigFile, source: ProjectSettings['source'], entry: ConfigEntry) => {
  return Effect.fromResult(requireKinds(source, entry)).pipe(
    Effect.mapBoth({
      onFailure: (problem) => {
        return invalidConfig(file, `the entry ${entry.id} cannot run anywhere: ${problem}`);
      },
      onSuccess: Option.match({
        onNone: Function.constant({}),
        onSome: (projectKinds) => {
          return {
            projectKinds,
          };
        },
      }),
    }),
  );
};

/**
 * A configuration file being loaded, with the stacks its entries' `stack` may name and the project source whose kinds
 * their `projectKind` may name.
 */
interface ScopedConfigFile extends EntriesConfigFile {
  readonly source: ProjectSettings['source'];
  readonly stacks: Stacks;
}

/**
 * Where an entry's Policy runs: its scope from `stack` or `whenFile`, and the kinds of its `projectKind` as the fields
 * of the Policy.
 */
const entryPlace = Effect.fnUntraced(function* (file: ScopedConfigFile, entry: ConfigEntry) {
  const scope = yield* entryScope(file, file.stacks, entry);
  const kindFields = yield* entryKinds(file, file.source, entry);

  return {
    kindFields,
    scope,
  };
});

/**
 * The folder of the configuration file that names each entry, by the entry's id: relative paths in an entry's options
 * start from it, also for an entry of a configuration that another one extends.
 */
export type EntryFolders = { readonly [Id in string]: string };

/**
 * The configuration file whose entries are built, with the folder of the file that names each of them.
 */
export interface EntriesConfigFile extends ConfigFile {
  readonly entryFolders: EntryFolders;
}

/**
 * The override an entry declares, as the fields of its Policy: none when it declares none.
 */
const entryOverride = (entry: PolicyEntry) => {
  return Option.match(Option.fromUndefinedOr(entry.override), {
    onNone: Function.constant({}),
    onSome: (override) => {
      return {
        override,
      };
    },
  });
};

/**
 * The entry a constructor builds its rule for, with the folder of the configuration file that names it when known.
 */
const ruleEntryOf = (file: EntriesConfigFile, entry: PolicyEntry): RuleEntry => {
  return Option.match(Record.get(file.entryFolders, entry.id), {
    onNone: Function.constant(entry),
    onSome: (configFolder) => {
      return Struct.assign(entry, {
        configFolder,
      });
    },
  });
};

/**
 * The names an entry's hint makes of its placeholders, as `{name}`, joined.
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
 * The rule an entry's constructor builds, with the entry's `hint` and `ruleDoc` applied; the configuration's failure
 * when the options do not decode or the hint names a placeholder the constructor does not fill.
 */
const entryRule = Effect.fnUntraced(function* (file: EntriesConfigFile, constructor: PolicyConstructor, entry: PolicyEntry) {
  const known = hintPlaceholders(constructor.hintFacts);
  const unknown = unknownPlaceholders(entry.hint ?? '', known);

  if (Array.isReadonlyArrayNonEmpty(unknown)) {
    return yield* invalidConfig(file, `the hint of ${entry.id} names ${bracedNames(unknown)}, which ${entry.use} does not fill (it fills ${bracedNames(known)})`);
  }

  const written = yield* Effect.fromResult(constructor.requireRule(entry.options ?? {}, ruleEntryOf(file, entry))).pipe(
    Effect.mapError((error) => {
      return invalidConfig(file, `the options of ${entry.id} do not decode (${error.message})`);
    }),
  );

  return withEntryText(written, entry);
});

/**
 * The Policy an entry configures, with where it runs: a Policy written in code as it is, an entry built by its
 * constructor.
 */
const entryPolicy = Effect.fn('entryPolicy')(function* (constructors: readonly PolicyConstructor[], file: ScopedConfigFile, entry: ConfigEntry) {
  const { kindFields, scope } = yield* entryPlace(file, entry);

  if (!isPolicyEntry(entry)) {
    const { projectKind: _projectKind, stack: _stack, whenFile: _whenFile, ...policy } = entry;

    const configured: ConfiguredPolicy<ConstructorServices> = {
      ...policy,
      ...kindFields,
      scope,
    };

    return configured;
  }

  const constructor = yield* entryConstructor(constructors, file, entry);

  const rule = yield* entryRule(file, constructor, entry);

  const configured: ConfiguredPolicy<ConstructorServices> = {
    ...rule,
    ...entrySettings(constructor, entry),
    id: entry.id,
    ...entryOverride(entry),
    ...kindFields,
    scope,
  };

  return configured;
});

/**
 * The Policies a configuration's entries configure, in their order, against the configuration's stacks and project
 * source.
 */
export const entryPolicies = (constructors: readonly PolicyConstructor[], file: EntriesConfigFile, projects: Pick<ProjectSettings, 'source' | 'stacks'>) => {
  return (entries: readonly ConfigEntry[]) => {
    return Effect.forEach(
      entries,
      (entry) => {
        return entryPolicy(
          constructors,
          {
            ...file,
            source: projects.source,
            stacks: projects.stacks,
          },
          entry,
        );
      },
      {
        concurrency: 1,
      },
    );
  };
};
