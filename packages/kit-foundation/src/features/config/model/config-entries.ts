import { Array, Function, Option, pipe, Predicate, Result } from 'effect';

import type { KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * An entry of a configuration, which its id names in messages and in an `extend`.
 */
export interface IdentifiedEntry<Id extends string = string> {
  readonly id: Id;
}

/**
 * An entry that names the constructor that builds it.
 */
export interface ConstructedEntry<Id extends string = string> extends IdentifiedEntry<Id> {
  /**
   * The name of the constructor that builds the entry.
   */
  readonly use: string;
}

/**
 * A constructor an entry may name, by its name.
 */
export interface NamedConstructor {
  readonly name: string;
}

/**
 * Fails with the given problem for the first id listed twice among the entries, since an id names one entry of a file:
 * a second entry never replaces the first. Replacing an entry by its id is what a configuration that `extend`s another
 * does, and there it may only tighten.
 */
export const requireUniqueIds = <Id extends string, Entry extends IdentifiedEntry<Id>>(entries: readonly Entry[], repeated: (id: Id) => string): Result.Result<readonly Entry[], string> => {
  const ids = Array.map(entries, (entry) => {
    return entry.id;
  });

  const repeatedId = Array.findFirst(ids, (id, index) => {
    return Array.contains(Array.take(ids, index), id);
  });

  return Option.match(repeatedId, {
    onNone: () => {
      return Result.succeed(entries);
    },
    onSome: (id) => {
      return Result.fail(repeated(id));
    },
  });
};

/**
 * The entries of a configuration that extends another one: the extended configuration's entries in their order, each
 * replaced by the local entry with its id where there is one, then the local entries with new ids. Whether each
 * replacement only tightens is checked apart ({@link overriddenEntries}).
 */
export const mergeEntries = <Entry extends IdentifiedEntry>(central: readonly Entry[], local: readonly Entry[]) => {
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
 * The pairs of an extended configuration's entry and the local entry that overrides it, by id, in the extended
 * configuration's order.
 */
export const overriddenEntries = <Entry extends IdentifiedEntry>(central: readonly Entry[], local: readonly Entry[]) => {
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
 * The constructor an entry's `use` names, or why there is none, naming the constructors the tool has.
 */
export const requireConstructor = <Constructor extends NamedConstructor, Id extends string>(tool: KitTool, constructors: readonly Constructor[], entry: ConstructedEntry<Id>): Result.Result<Constructor, string> => {
  const names = Array.map(constructors, (constructor) => {
    return constructor.name;
  });

  return Result.fromOption(
    Array.findFirst(constructors, (constructor) => {
      return constructor.name === entry.use;
    }),
    () => {
      return `the entry ${entry.id} uses ${entry.use}, which is not a ${tool.constructorNoun} of ${tool.name} (it has ${pipe(names, Array.join(', '), Option.liftPredicate(Predicate.isTruthy), Option.getOrElse(Function.constant('none')))})`;
    },
  );
};
