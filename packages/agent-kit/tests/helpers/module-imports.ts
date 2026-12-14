import { Array, Function, pipe, Predicate, Result, String } from 'effect';

/**
 * A comment that opens its line, to its end: a block comment (a documentation comment included) or a line comment. A
 * comment after code stays, so a `//` or a `/*` inside a text or a glob never hides the code that follows it.
 */
const LEADING_COMMENT = /^[ \t]*(?:\/\*[\s\S]*?\*\/|\/\/.*$)/gmu;

/**
 * An `import` or `export … from` statement with a single-quoted specifier, as the formatter writes it: a bare import,
 * or a clause of a default name, a namespace and names in braces, with import attributes or none. `type` holds the
 * modifier of a statement that carries types alone, which Node erases with its specifier.
 */
const MODULE_STATEMENT = /^[ \t]*(?:import|export)\s+(?<type>type\s+(?!from\b))?(?:(?:[\w$]+(?:\s*,\s*(?:\{[\w$\s,]*\}|\*\s+as\s+[\w$]+))?|\{[\w$\s,]*\}|\*(?:\s+as\s+[\w$]+)?)\s*from\s*)?'(?<specifier>[^'\n]+)'(?:\s*with\s*\{[^}]*\})?;?[ \t]*$/gmu;

/**
 * What marks a line that loads a module: the keyword `import` (but for the properties of `import.meta` that load
 * nothing), `require`, or a `from` before a text.
 */
const LOADS_A_MODULE = /\bimport\b(?!\.meta\.(?:dirname|filename|main|url)\b)|\brequire\b|\bfrom\s*['"`]/u;

/**
 * A module's text without the comments that open a line.
 */
const withoutComments = (text: string): string => {
  return String.replaceAll(text, LEADING_COMMENT, '');
};

/**
 * The specifier of every static import and re-export of a module's text that Node evaluates on type stripping, in the
 * order written: a statement of any clause (names, a default, a namespace, `*`, none), and not one of types alone.
 */
export const loadedSpecifiers = (text: string): readonly string[] => {
  return pipe(
    withoutComments(text),
    String.matchAll(MODULE_STATEMENT),
    Array.fromIterable,
    Array.filterMap(({ groups }) => {
      const specifier = groups?.specifier;

      if (Predicate.isUndefined(specifier) || Predicate.isNotUndefined(groups?.type)) {
        return Result.failVoid;
      }

      return Result.succeed(specifier);
    }),
  );
};

/**
 * The lines of a module's text that load a module in a way {@link loadedSpecifiers} does not read (a dynamic
 * `import()`, a `require`, a specifier that is no single-quoted text, a clause it does not know), trimmed: a caller
 * that follows imports fails on them, since what such a line loads is unknown.
 */
export const unreadImports = (text: string): readonly string[] => {
  return pipe(
    withoutComments(text),
    String.replaceAll(MODULE_STATEMENT, ''),
    String.split('\n'),
    Array.filterMap((line) => {
      return Result.liftPredicate(
        String.trim(line),
        (trimmed) => {
          return LOADS_A_MODULE.test(trimmed);
        },
        Function.constUndefined,
      );
    }),
  );
};
