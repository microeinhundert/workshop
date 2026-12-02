import { Array, Function, HashSet, Option, pipe, Record, Result, String } from 'effect';
import { Url } from 'effect/http';
import { type Node, parseSync } from 'oxc-parser';

import { nodesInField, stringField } from './chunk-syntax.ts';

/**
 * The chunks of a bundle each chunk imports statically, by their paths in the bundle.
 */
export type ChunkImports = { readonly [File in string]: readonly string[] };

/**
 * The kinds of statement that import or re-export another module statically.
 */
const STATIC_IMPORT_TYPES: readonly Node['type'][] = ['ExportAllDeclaration', 'ExportNamedDeclaration', 'ImportDeclaration'];

/**
 * A specifier resolved against the path in the bundle of the chunk that imports it, when it is relative.
 */
const resolvedIn = (file: string, specifier: string): readonly string[] => {
  if (!pipe(specifier, String.startsWith('.'))) {
    return [];
  }

  return Result.match(Url.fromString(specifier, `file:///${file}`), {
    onFailure: Function.constant([]),
    onSuccess: (url) => {
      return [pipe(url.pathname, String.slice(1))];
    },
  });
};

/**
 * The chunks of the bundle a chunk imports or re-exports statically, by their paths in the bundle, resolved against the
 * chunk's own path; Node's modules and dynamic imports are left out.
 */
export const staticImports = (file: string, source: string): readonly string[] => {
  const { program } = parseSync(file, source, {
    sourceType: 'module',
  });

  const specifiers = Array.flatMap(program.body, (statement) => {
    if (!Array.contains(STATIC_IMPORT_TYPES, statement.type)) {
      return [];
    }

    return Array.flatMap(nodesInField(statement, 'source'), (literal) => {
      return stringField(literal, 'value');
    });
  });

  return Array.flatMap(specifiers, (specifier) => {
    return resolvedIn(file, specifier);
  });
};

/**
 * Every chunk the given chunks import, directly or through others, added to the ones already reached.
 */
const reachedFrom = (imports: ChunkImports, from: readonly string[], reached: HashSet.HashSet<string>): HashSet.HashSet<string> => {
  const next = pipe(
    from,
    Array.flatMap((file) => {
      return Option.getOrElse(Record.get(imports, file), Function.constant([]));
    }),
    Array.dedupe,
    Array.filter((file) => {
      return !HashSet.has(reached, file);
    }),
  );

  if (Array.isReadonlyArrayEmpty(next)) {
    return reached;
  }

  return reachedFrom(imports, next, HashSet.union(reached, HashSet.fromIterable(next)));
};

/**
 * The chunks that import themselves through their static imports ({@link staticImports}, by chunk): the chunks of an
 * import cycle, whose function declarations stay where they are (`DeclarationPlacement` in compile-hints.ts).
 */
export const chunksInImportCycles = (imports: ChunkImports): HashSet.HashSet<string> => {
  return pipe(
    Record.keys(imports),
    Array.filter((file) => {
      return HashSet.has(reachedFrom(imports, [file], HashSet.empty()), file);
    }),
    HashSet.fromIterable,
  );
};
