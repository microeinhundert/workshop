import * as effect from 'effect';
import { Array, Data, Function, HashSet, Option, Order, pipe, Predicate, Record, Result, String } from 'effect';
import * as ai from 'effect/ai';
import * as cli from 'effect/cli';
import * as crypto from 'effect/crypto';
import * as http from 'effect/http';
import * as process from 'effect/process';
import * as rpc from 'effect/rpc';
import * as sql from 'effect/sql';
import * as testing from 'effect/testing';
import type { SourceCode } from 'vite-plus/lint/plugins';

/**
 * The modules of Effect outside its index, with the path that exports them.
 */
const SUBPATHS = [
  {
    modules: ai,
    path: 'effect/ai',
  },
  {
    modules: cli,
    path: 'effect/cli',
  },
  {
    modules: crypto,
    path: 'effect/crypto',
  },
  {
    modules: http,
    path: 'effect/http',
  },
  {
    modules: process,
    path: 'effect/process',
  },
  {
    modules: rpc,
    path: 'effect/rpc',
  },
  {
    modules: sql,
    path: 'effect/sql',
  },
  {
    modules: testing,
    path: 'effect/testing',
  },
];

/**
 * The functions of Effect's index that code calls by their own name.
 */
const FUNCTIONS = HashSet.make('flow', 'pipe');

/**
 * The modules of Effect's index with the name of a type of TypeScript's own (`Record<string, number>`), which a code
 * means where it reads no member.
 */
const LANGUAGE_TYPES = HashSet.make('Iterable', 'Record');

/**
 * The words of a code that may name a module, each with the member read from it, if one is; not the end of a path
 * (`'effect/Effect'`).
 */
const MENTION = /(?<![\w$/])([A-Z]\w*)(?:\.([A-Za-z]\w*))?/gu;

/**
 * A call of one of the {@link FUNCTIONS}.
 */
const FUNCTION_CALL = /(?<![\w$.])(flow|pipe)\(/gu;

/**
 * The name a declaration gives.
 */
const DECLARATION = /\b(?:class|const|enum|function\*?|interface|let|namespace|type|var)\s+(\w+)/gu;

/**
 * The names an import gives, with the ones it reads them by.
 */
const IMPORT_LIST = /\bimport\b([^;'"]*?)\bfrom\b/gu;

/**
 * The names a destructuring declaration gives, with the ones it reads them by.
 */
const PATTERN = /\b(?:const|let|var)\s*([{[][^=;]*?)=/gu;

/**
 * A word a code mentions, with the member read from it, if one is.
 */
interface Mention {
  readonly member: Option.Option<string>;
  readonly name: string;
}

/**
 * A name to import, and the path that exports it.
 */
class NamedImport extends Data.Class<{
  readonly name: string;
  readonly path: string;
}> {}

/**
 * What a group of a match captured, where it captured anything.
 */
const captured = (found: RegExpMatchArray, group: number): Option.Option<string> => {
  return Option.filter(Array.get(found, group), Predicate.isString);
};

/**
 * What the first group of each match of a pattern captured.
 */
const captures = (code: string, pattern: RegExp): readonly string[] => {
  return pipe(
    String.matchAll(code, pattern),
    Array.fromIterable,
    Array.map((found) => {
      return captured(found, 1);
    }),
    Array.getSomes,
  );
};

/**
 * The names a code declares or imports, read from its text.
 */
const declaredIn = (code: string): HashSet.HashSet<string> => {
  const listed = Array.flatMap([...captures(code, IMPORT_LIST), ...captures(code, PATTERN)], String.split(/\W+/u));

  return HashSet.fromIterable([...captures(code, DECLARATION), ...listed]);
};

/**
 * The words a code mentions that may name a module or a function of Effect.
 */
const mentionsIn = (code: string): readonly Mention[] => {
  const words = pipe(
    String.matchAll(code, MENTION),
    Array.fromIterable,
    Array.map((found) => {
      return Option.map(captured(found, 1), (name): Mention => {
        return {
          member: captured(found, 2),
          name,
        };
      });
    }),
    Array.getSomes,
  );

  const calls = Array.map(captures(code, FUNCTION_CALL), (name): Mention => {
    return {
      member: Option.none(),
      name,
    };
  });

  return [...words, ...calls];
};

/**
 * What a mentioned name is looked up in: the exports of a path of Effect, or the globals of the language.
 */
type Modules = (typeof SUBPATHS)[number]['modules'] | typeof effect | typeof globalThis;

/**
 * Whether a path or the language has something of a mention's name that has its member.
 */
const holdsMember = (modules: Modules, { member, name }: Mention): boolean => {
  const named = pipe(
    modules,
    Option.liftPredicate(Predicate.hasProperty(name)),
    Option.map((owner) => {
      return owner[name];
    }),
  );

  return Option.exists(Option.all([named, member]), ([found, read]) => {
    return Predicate.hasProperty(found, read);
  });
};

/**
 * Whether a name is one of a module or a function of Effect's index that the language does not have.
 */
const isIndexName = (name: string): boolean => {
  if (Predicate.hasProperty(globalThis, name) || HashSet.has(LANGUAGE_TYPES, name)) {
    return false;
  }

  if (!Predicate.hasProperty(effect, name)) {
    return false;
  }

  return HashSet.has(FUNCTIONS, name) || /^[A-Z]/u.test(name);
};

/**
 * Whether a word means a module or a function of Effect's index: it is one of its names, where the language has the
 * name too only with a member it lacks there (`Array.filterMap`, `Record.map`).
 */
const meansIndex = (mention: Mention): boolean => {
  if (HashSet.has(LANGUAGE_TYPES, mention.name)) {
    return Option.isSome(mention.member);
  }

  if (isIndexName(mention.name)) {
    return true;
  }

  return holdsMember(effect, mention) && !holdsMember(globalThis, mention);
};

/**
 * The path that exports what a word means: Effect's index ({@link meansIndex}), or a subpath for a member of its module
 * (`ChildProcess.make`). None for any other word.
 */
const pathOf = (mention: Mention): Option.Option<string> => {
  if (meansIndex(mention)) {
    return Option.some('effect');
  }

  return Option.map(
    Array.findFirst(SUBPATHS, ({ modules }) => {
      return holdsMember(modules, mention);
    }),
    ({ path }) => {
      return path;
    },
  );
};

/**
 * A path, and the names to import from it.
 */
type ImportsOfPath = readonly [path: string, imports: readonly NamedImport[]];

/**
 * Orders the imports by their path, those of the index first.
 */
const BY_PATH = Order.mapInput(String.Order, ([path]: ImportsOfPath) => {
  return path;
});

/**
 * The import of some names from the path they all have, in one line.
 */
const importLine = ([path, imports]: ImportsOfPath): string => {
  const names = Array.map(imports, ({ name }) => {
    return name;
  });

  return `import { ${Array.join(Array.sort(names, String.Order), ', ')} } from '${path}';`;
};

/**
 * The imports of Effect a case leaves out, as the text to add at the end of its code, where they move no line or column
 * an expected error names: an import holds for the whole module wherever it stands. A suite may then write
 * `Effect.map(…)` alone, and the rule still meets the binding it meets in a file. The names are read from the text, so
 * a word of a string may add an import nothing uses; a name that is missed fails the case
 * ({@link undeclaredEffectNames}).
 */
export const missingEffectImports = (code: string): string => {
  const declared = declaredIn(code);

  const missing = Array.filterMap(mentionsIn(code), (mention) => {
    if (HashSet.has(declared, mention.name)) {
      return Result.failVoid;
    }

    return Result.fromOption(
      Option.map(pathOf(mention), (path) => {
        return new NamedImport({
          name: mention.name,
          path,
        });
      }),
      Function.constVoid,
    );
  });

  const lines = pipe(
    Array.groupBy(Array.dedupe(missing), ({ path }) => {
      return path;
    }),
    Record.toEntries,
    Array.sort(BY_PATH),
    Array.map(importLine),
  );

  if (Array.isReadonlyArrayEmpty(lines)) {
    return '';
  }

  return `\n\n${Array.join(lines, '\n')}`;
};

/**
 * The names of Effect's index a case still uses that nothing in it declares or imports.
 */
export const undeclaredEffectNames = ({ scopeManager }: SourceCode): readonly string[] => {
  const free = Option.match(Option.fromNullishOr(scopeManager.globalScope), {
    onNone: Array.empty<string>,
    onSome: ({ through }) => {
      return Array.map(through, ({ identifier }) => {
        return identifier.name;
      });
    },
  });

  return Array.dedupe(Array.filter(free, isIndexName));
};
