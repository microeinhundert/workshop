import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';
import { Url } from 'effect/http';
import { type Node, parseSync, visitorKeys } from 'oxc-parser';

import { nodesInField, stringField } from '../compile-hints/chunk-syntax.ts';
import { BOUNDARY_ADVICE, OFF_CHUNK_EXPORTS, OPTION_GRAMMAR_CHUNK, SHELL_SYNTAX_CHUNK } from './shell-syntax-chunk.ts';

/**
 * Where the shell parser's entry module lies in the repository,
 * which `@microeinhundert/harness-kit-shell-syntax` names.
 */
const SHELL_SYNTAX_ENTRY = 'projects/harness-kit/packages/shell-syntax/src/app/shell-syntax.ts';

/**
 * Where the shell parser's sources lie in the repository, which its own `#src/` alias names.
 */
const SHELL_SYNTAX_SOURCES = 'projects/harness-kit/packages/shell-syntax/src';

/**
 * The prefix of the kit's own import alias for its sources.
 */
const SOURCE_ALIAS = '#src/';

/**
 * The nodes whose body runs only when they are called, not while their module loads.
 */
const FUNCTION_TYPES: readonly string[] = ['ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression'];

/**
 * The nodes that name types only, which leave nothing behind at run time.
 */
const TYPE_TYPES: readonly string[] = ['TSDeclareFunction', 'TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'TSTypeAnnotation', 'TSTypeParameterDeclaration', 'TSTypeParameterInstantiation'];

/**
 * The nodes whose `key` is a name, not a reference, unless computed.
 */
const KEYED_TYPES: readonly string[] = ['MethodDefinition', 'Property', 'PropertyDefinition'];

/**
 * The fields of a member expression and of a keyed node that hold a name when not computed.
 */
const NAME_KEYS: readonly string[] = ['key', 'property'];

/**
 * Where a module a specifier names lies in the repository, for the kit's alias, the parser's package and a relative
 * path; none for any other package, which imports neither chunk.
 */
const importedPath = (file: string, specifier: string): Option.Option<string> => {
  if (pipe(specifier, String.startsWith('@microeinhundert/harness-kit-shell-syntax'))) {
    return Option.some(SHELL_SYNTAX_ENTRY);
  }

  if (pipe(specifier, String.startsWith(SOURCE_ALIAS))) {
    return Option.some(`projects/harness-kit/packages/harness-kit/src/${pipe(specifier, String.slice(SOURCE_ALIAS.length))}`);
  }

  if (!pipe(specifier, String.startsWith('.'))) {
    return Option.none();
  }

  return Option.map(Result.getSuccess(Url.fromString(specifier, `file:///${file}`)), (url) => {
    return pipe(url.pathname, String.slice(1));
  });
};

/**
 * Whether a module lies in the shell parser's chunk.
 */
const isInChunk = (file: string) => {
  return SHELL_SYNTAX_CHUNK.test(file);
};

/**
 * The local names of the values a module imports from modules on the other side
 * of the shell parser's chunk boundary; a type it imports leaves nothing to use.
 */
const boundaryImports = (file: string, program: Node): readonly string[] => {
  return Array.flatMap(nodesInField(program, 'body'), (statement) => {
    if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') {
      return [];
    }

    const crosses = Option.exists(importedPath(file, statement.source.value), (imported) => {
      return isInChunk(imported) !== isInChunk(file);
    });

    if (!crosses) {
      return [];
    }

    return Array.flatMap(statement.specifiers, (specifier) => {
      if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') {
        return [];
      }

      if (specifier.type === 'ImportSpecifier' && Array.contains(OFF_CHUNK_EXPORTS, Option.getOrElse(Array.head(stringField(specifier.imported, 'name')), Function.constant('')))) {
        return [];
      }

      return stringField(specifier.local, 'name');
    });
  });
};

/**
 * The fields of a node a reference may sit in: all of them, but the name of a member or a key that is not computed.
 */
const referenceKeys = (node: Node): readonly string[] => {
  const keys: readonly string[] = Option.getOrElse(Record.get(visitorKeys, node.type), Function.constant([]));
  const named = node.type === 'MemberExpression' || Array.contains(KEYED_TYPES, node.type);

  if (!named || (Predicate.hasProperty(node, 'computed') && Predicate.isTruthy(node.computed))) {
    return keys;
  }

  return Array.difference(keys, NAME_KEYS);
};

/**
 * The nodes below a node that run while its module loads: not a function's
 * body, a type, or a name that is a key or a property rather than a reference.
 */
const loadTimeChildren = (node: Node): readonly Node[] => {
  return pipe(
    referenceKeys(node),
    Array.flatMap((key) => {
      return nodesInField(node, key);
    }),
    Array.filter((child) => {
      return !Array.contains(FUNCTION_TYPES, child.type) && !Array.contains(TYPE_TYPES, child.type);
    }),
  );
};

/**
 * The names a node references while its module loads, itself and below.
 */
const loadTimeNames = (node: Node): readonly string[] => {
  const below = Array.flatMap(loadTimeChildren(node), loadTimeNames);

  if (node.type !== 'Identifier') {
    return below;
  }

  return [...stringField(node, 'name'), ...below];
};

/**
 * The values a module (`file`, its path in the repository) imports across the boundary of the shell parser's
 * chunk and uses while it loads, outside any function: the parser's chunk and the chunk of the kit's modules
 * that read a command with it import each other, so whichever loads first runs before the other has defined
 * what it exports, and such a use reads `undefined` (`Schema.is(Word)` at the top level fails with "Cannot
 * read properties of undefined (reading 'ast')"). Each name once, in the order it is first used.
 */
export const loadTimeBoundaryUses = (file: string, source: string): readonly string[] => {
  const { program } = parseSync(file, source, {
    sourceType: 'module',
  });

  const imported = boundaryImports(file, program);

  if (Array.isReadonlyArrayEmpty(imported)) {
    return [];
  }

  const used = Array.flatMap(
    Array.filter(nodesInField(program, 'body'), (statement) => {
      return statement.type !== 'ImportDeclaration';
    }),
    loadTimeNames,
  );

  return pipe(
    used,
    Array.filter((name) => {
      return Array.contains(imported, name);
    }),
    Array.dedupe,
  );
};

/**
 * One line per value a module uses across the boundary while it loads
 * ({@link loadTimeBoundaryUses}), saying what is wrong and the fix, since the failure shows only in
 * the full suite or the bundle, where the chunks load in the order that leaves the value undefined.
 */
export const boundaryUseReport = (file: string, names: readonly string[]): readonly string[] => {
  return Array.map(names, (name) => {
    return `${file}: \`${name}\` is used while its module loads (called or read at module level) but comes from across the shell parser chunk boundary, where it is still undefined when the chunks load in the other order, which fails only in the full suite or the bundle; ${BOUNDARY_ADVICE}`;
  });
};

/**
 * The exports of the parser's entry (`source`, its text) that come from a module outside the
 * chunk, the option grammar: what `OFF_CHUNK_EXPORTS` must list, since a module that imports
 * one crosses no chunk boundary. A type export is left out, which leaves nothing at run time.
 */
export const offChunkExportsOf = (source: string): readonly string[] => {
  const { program } = parseSync(SHELL_SYNTAX_ENTRY, source, {
    sourceType: 'module',
  });

  return Array.flatMap(nodesInField(program, 'body'), (statement) => {
    if (statement.type !== 'ExportNamedDeclaration' || statement.exportKind === 'type' || Predicate.isNull(statement.source)) {
      return [];
    }

    if (!OPTION_GRAMMAR_CHUNK.test(pipe(statement.source.value, String.replace(SOURCE_ALIAS, `${SHELL_SYNTAX_SOURCES}/`)))) {
      return [];
    }

    const values = Array.filter(statement.specifiers, (specifier) => {
      return specifier.exportKind !== 'type';
    });

    return Array.flatMap(values, (specifier) => {
      return stringField(specifier.exported, 'name');
    });
  });
};
