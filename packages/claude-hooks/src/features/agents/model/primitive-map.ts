import { Array, Filter, Function, Option, pipe, RegExp, Result, String } from 'effect';

/**
 * The line of a task in the primitive map that names the modules to check, its specifiers following the label.
 */
const MODULES_LINE = /^\s*- Modules to check:(.*)$/u;

/**
 * A backticked path below `node_modules/`, without spaces, placeholders (`<`, `>`) or wildcards.
 */
const NODE_MODULES_PATH = new RegExp.RegExp('`(node_modules/[^`\\s<>*]+)`', 'gu');

/**
 * A backticked token.
 */
const BACKTICKED = new RegExp.RegExp('`([^`]+)`', 'gu');

/**
 * A module specifier: a package name (scoped or not), then the subpath inside it.
 */
const SPECIFIER = /^(@[a-z0-9-]+\/[a-z0-9-]+|[a-z0-9-]+)(?:\/(.+))?$/u;

/**
 * The package of a module specifier and the subpath inside it, empty for the package itself.
 */
export interface ModuleSpecifier {
  readonly packageName: string;
  readonly subpath: string;
}

/**
 * The first capture group of every match of a global pattern in a text.
 */
const captures = (text: string, pattern: RegExp) => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map((match) => {
      return Array.get(match, 1);
    }),
    Array.getSomes,
  );
};

/**
 * Every backticked `node_modules/` path of the map, in order and without duplicates.
 */
export const mapPaths = (text: string) => {
  return Array.dedupe(captures(text, NODE_MODULES_PATH));
};

/**
 * Every module specifier the map's tasks list after "Modules to check", in order and without duplicates.
 */
export const mapSpecifiers = (text: string) => {
  return pipe(
    text,
    String.split('\n'),
    Array.flatMap((line) => {
      return pipe(
        line,
        String.match(MODULES_LINE),
        Option.flatMap(Array.get(1)),
        Option.map((modules) => {
          return captures(modules, BACKTICKED);
        }),
        Option.getOrElse(Array.empty<string>),
      );
    }),
    Array.dedupe,
  );
};

/**
 * The start of a task of the map: a list item whose bold text names the task.
 */
const TASK_ITEM = /\n(?=- \*\*)/u;

/**
 * The first line of every task of the map that holds no "Modules to check" line in the form `mapSpecifiers` reads, so a
 * task whose line drifted from that form is not skipped silently.
 */
export const tasksWithoutModules = (text: string) => {
  return pipe(
    text,
    String.split(TASK_ITEM),
    Array.filter(String.startsWith('- **')),
    Array.filterMap((item) => {
      const lines = pipe(item, String.split('\n'), Array.takeWhile(String.isNonEmpty));

      const listed = Array.some(lines, (line) => {
        return MODULES_LINE.test(line);
      });

      if (listed) {
        return Result.failVoid;
      }

      return Result.fromOption(Array.head(lines), Function.constVoid);
    }),
  );
};

/**
 * A fenced block of the map, whatever its language tag (`sh`, `bash`, `shell` or none).
 */
const SHELL_BLOCK = new RegExp.RegExp('```[a-z]*\\n([\\s\\S]*?)```', 'gu');

/**
 * Every command line of the map's fenced blocks.
 */
export const mapCommands = (text: string) => {
  return pipe(
    captures(text, SHELL_BLOCK),
    Array.flatMap(String.split('\n')),
    Array.filterMap((line) => {
      return pipe(line, String.trim, Filter.fromPredicate(String.isNonEmpty));
    }),
  );
};

/**
 * The package and subpath of a module specifier, none when it is not one.
 */
export const parseSpecifier = (specifier: string): Option.Option<ModuleSpecifier> => {
  return pipe(
    specifier,
    String.match(SPECIFIER),
    Option.flatMap((match) => {
      return Option.map(Array.get(match, 1), (packageName) => {
        return {
          packageName,
          subpath: pipe(Array.get(match, 2), Option.flatMap(Option.fromUndefinedOr), Option.getOrElse(Function.constant(''))),
        };
      });
    }),
  );
};

/**
 * The files below `node_modules/` that may hold a module: `src/<subpath>.ts`, or `src/<subpath>/index.ts` for a
 * folder of modules; the package itself is `src/index.ts`.
 */
export const moduleFiles = ({ packageName, subpath }: ModuleSpecifier) => {
  if (String.isEmpty(subpath)) {
    return [`node_modules/${packageName}/src/index.ts`];
  }

  return [`node_modules/${packageName}/src/${subpath}.ts`, `node_modules/${packageName}/src/${subpath}/index.ts`];
};

/**
 * Whether a subpath lies in an `internal` folder.
 */
const isInternal = (subpath: string) => {
  return pipe(subpath, String.split('/'), Array.contains('internal'));
};

/**
 * Whether the keys of a package's `exports` map admit the subpath: the subpath itself or the `./*` wildcard, and never
 * an `internal` folder.
 */
export const exportsAdmit = (keys: readonly string[], subpath: string) => {
  const key = String.isEmpty(subpath) ? '.' : `./${subpath}`;

  const listed = Array.some([key, './*'], (candidate) => {
    return Array.contains(keys, candidate);
  });

  return !isInternal(subpath) && listed;
};
