import { Array, Boolean, Duration, Function, Option, Order, pipe, Predicate, Result, String } from 'effect';

import { type ConfigEntry, isPolicyEntry, type PolicyEntry } from '#src/features/config/model/harness-config.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { FailMode, PolicyOverride } from '#src/features/hook/model/policy.ts';
import { type KindFields, projectKindNames } from '#src/features/project/model/project-kinds.ts';
import type { ScopeFields } from '#src/features/project/model/stacks.ts';

/**
 * The settings of a Policy an entry configures once the constructor's defaults are applied: what a fail mode and a
 * timeout allow when the Policy cannot decide.
 */
export interface PolicySettings {
  readonly failMode: FailMode;
  readonly timeout: Duration.Duration;
}

/**
 * Fails with the first id listed twice among the entries, since a Policy's id names it in messages and in an `extend`.
 * A second entry never replaces the first, not even one a preset spread in (`GIT_CONVENTIONS`): replacing an entry by
 * its id is what a configuration that `extend`s another does, and there it may only tighten. A configuration changes a
 * preset's entry by mapping over the preset, or filters it out and writes its own.
 */
export const requireUniqueIds = (entries: readonly ConfigEntry[]): Result.Result<readonly ConfigEntry[], string> => {
  const ids = Array.map(entries, (entry) => {
    return entry.id;
  });

  const repeated = Array.findFirst(ids, (id, index) => {
    return Array.contains(Array.take(ids, index), id);
  });

  return Option.match(repeated, {
    onNone: () => {
      return Result.succeed(entries);
    },
    onSome: (id) => {
      return Result.fail(`the Policy id ${id} is listed twice; an id names one entry of a file, so to change an entry a preset such as GIT_CONVENTIONS spreads in, map over the preset or filter the entry out instead of adding a second one`);
    },
  });
};

/**
 * Whether a fail mode change opens a Policy: closed in the extended configuration, open in the local one.
 */
const opens = (central: PolicySettings, local: PolicySettings) => {
  return central.failMode === 'closed' && local.failMode === 'open';
};

/**
 * Whether a timeout change makes an open Policy give up sooner, and so let calls through more often.
 */
const failsOpenSooner = (central: PolicySettings, local: PolicySettings) => {
  return local.failMode === 'open' && Duration.isLessThan(local.timeout, central.timeout);
};

/**
 * Each way the local settings of a Policy loosen those of the extended configuration: opening its fail mode, or
 * shortening the timeout of an open Policy. Closing a fail mode tightens it, and so does any timeout of a closed Policy,
 * which denies when it runs out.
 */
export const settingLoosenings = (central: PolicySettings, local: PolicySettings) => {
  const loosenings = [
    {
      applies: opens(central, local),
      loosening: 'opens its fail mode',
    },
    {
      applies: failsOpenSooner(central, local),
      loosening: `shortens its timeout to ${Duration.format(local.timeout)} while it fails open`,
    },
  ];

  return Array.filterMap(loosenings, ({ applies, loosening }) => {
    if (applies) {
      return Result.succeed(loosening);
    }

    return Result.failVoid;
  });
};

/**
 * The entries of a configuration that extends another one: the extended configuration's entries in their order, each
 * replaced by the local entry with its id where there is one, then the local entries with new ids. Whether each
 * replacement only tightens is checked apart.
 */
export const mergeEntries = (central: readonly ConfigEntry[], local: readonly ConfigEntry[]) => {
  const centralIds = Array.map(central, (entry) => {
    return entry.id;
  });

  return Array.appendAll(
    Array.map(central, (centralEntry) => {
      return pipe(
        Array.findFirst(local, (localEntry) => {
          return localEntry.id === centralEntry.id;
        }),
        Option.getOrElse(Function.constant(centralEntry)),
      );
    }),
    Array.filter(local, (entry) => {
      return !Array.contains(centralIds, entry.id);
    }),
  );
};

/**
 * The pairs of an extended configuration's entry and the local entry that overrides it, by id.
 */
export const overriddenEntries = (central: readonly ConfigEntry[], local: readonly ConfigEntry[]) => {
  return Array.flatMap(central, (centralEntry) => {
    return pipe(
      Array.findFirst(local, (localEntry) => {
        return localEntry.id === centralEntry.id;
      }),
      Option.map((localEntry) => {
        return [
          {
            central: centralEntry,
            local: localEntry,
          },
        ];
      }),
      Option.getOrElse(Array.empty),
    );
  });
};

/**
 * Each way a local entry's override loosens the extended configuration's Policy: an environment variable or an allow
 * file the extended entry does not declare, since either lets through what the Policy refuses.
 */
export const overrideLoosenings = (central: PolicyOverride | undefined, local: PolicyOverride | undefined) => {
  const loosenings = [
    {
      added: Option.filter(Option.fromUndefinedOr(local?.env), (env) => {
        return env !== central?.env;
      }),
      loosening: (env: string) => {
        return `declares the override variable ${env}`;
      },
    },
    {
      added: Option.filter(Option.fromUndefinedOr(local?.allowFile), (file) => {
        return file !== central?.allowFile;
      }),
      loosening: (file: string) => {
        return `declares the override allow file ${file}`;
      },
    },
  ];

  return Array.filterMap(loosenings, ({ added, loosening }) => {
    return Result.fromOption(Option.map(added, loosening), Function.constVoid);
  });
};

/**
 * The entries of the root of an `extend` chain with the Policies that are on by default: for each constructor with a
 * `defaultId` that no entry uses, an entry with its default options. A configuration switches one off or changes it
 * with an entry of its own that uses the constructor.
 */
export const withDefaultEntries = (constructors: readonly PolicyConstructor[], entries: readonly ConfigEntry[]): readonly ConfigEntry[] => {
  const used = Array.filterMap(entries, (entry) => {
    if (!isPolicyEntry(entry)) {
      return Result.failVoid;
    }

    return Result.succeed(entry.use);
  });

  const defaults = Array.filterMap(constructors, (constructor) => {
    if (Array.contains(used, constructor.name)) {
      return Result.failVoid;
    }

    return Result.fromOption(
      Option.map(constructor.defaultId, (id): PolicyEntry => {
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
 * Where an entry says it runs: its `stack`, `whenFile` and `projectKind`.
 */
type PlaceFields = KindFields & ScopeFields;

/**
 * Whether an entry runs everywhere: it gives none of `stack`, `whenFile` and `projectKind`.
 */
const unscoped = (fields: PlaceFields) => {
  return Predicate.isUndefined(fields.stack ?? fields.whenFile ?? fields.projectKind);
};

/**
 * The kinds an entry names, sorted, so two entries naming the same kinds in another order are the same.
 */
const sortedKinds = (fields: KindFields) => {
  return Option.map(projectKindNames(fields), Array.sort(Order.String));
};

/**
 * Tells two entries' kinds apart, whichever order they name them in.
 */
const SAME_KINDS = Option.makeEquivalence(Array.makeEquivalence(String.Equivalence));

/**
 * Whether two entries run in the same place.
 */
const sameScope = (central: PlaceFields, local: PlaceFields) => {
  const sameFile = central.whenFile === local.whenFile;
  const sameStack = central.stack === local.stack;

  return Boolean.every([sameFile, sameStack, SAME_KINDS(sortedKinds(central), sortedKinds(local))]);
};

/**
 * How a local entry's `whenFile` or `stack` names where it runs; none without either.
 */
const markerPlace = (local: ScopeFields) => {
  const file = Option.map(Option.fromUndefinedOr(local.whenFile), (name) => {
    return `file ${name}`;
  });

  const stack = Option.map(Option.fromUndefinedOr(local.stack), (name) => {
    return `stack ${name}`;
  });

  return Option.orElse(file, Function.constant(stack));
};

/**
 * How a local entry's `projectKind` names where it runs; none without one.
 */
const kindPlace = (local: KindFields) => {
  return Option.map(projectKindNames(local), (kinds) => {
    return `project kind ${Array.join(kinds, ', ')}`;
  });
};

/**
 * Each way a local entry loosens where the extended configuration's entry runs: a `stack`, `whenFile` or `projectKind`
 * it adds or changes runs the Policy in fewer places. Dropping the scope runs it everywhere, which tightens it.
 */
export const scopeLoosenings = (central: PlaceFields, local: PlaceFields) => {
  if (unscoped(local) || sameScope(central, local)) {
    return Array.empty<string>();
  }

  const places = [...Option.toArray(markerPlace(local)), ...Option.toArray(kindPlace(local))];

  return [`narrows where it runs to ${Array.join(places, ' and ')}`];
};
