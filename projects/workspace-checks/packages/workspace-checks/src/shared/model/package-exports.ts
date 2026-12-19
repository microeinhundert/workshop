import { Array, pipe, Predicate, Record, type Schema, String } from 'effect';

/**
 * The subpath of the package itself, which a manifest's `exports` names implicitly when it holds a single target or an
 * object of conditions.
 */
export const PACKAGE_SUBPATH = '.';

/**
 * A manifest's `exports` and every value nested in it: a target, `null` that excludes a subpath, a list of fallbacks,
 * or an object of subpaths or conditions.
 */
export type ExportsTree = Schema.Tree<null | string>;

/**
 * One target of a package's `exports`: the subpath it is published at (`.`, `./plugin`, `./*`), the conditions that
 * lead to it from outer to inner (`browser`, `types`, `default`), and the path it points at, as the manifest writes it
 * (`./src/app/plugin.ts`).
 */
export interface PackageExport {
  readonly conditions: readonly string[];
  readonly subpath: string;
  readonly target: string;
}

/**
 * The targets a value of `exports` holds below a subpath, reached through the conditions so far: a string is a target,
 * `null` excludes the subpath, an array lists fallbacks and an object nests conditions.
 */
const targetsOf = (value: ExportsTree, subpath: string, conditions: readonly string[]): readonly PackageExport[] => {
  if (Predicate.isString(value)) {
    return [
      {
        conditions,
        subpath,
        target: value,
      },
    ];
  }

  if (Predicate.isNull(value)) {
    return [];
  }

  if (Array.isArray<ExportsTree>(value)) {
    return Array.flatMap(value, (fallback) => {
      return targetsOf(fallback, subpath, conditions);
    });
  }

  return Array.flatMap(Record.toEntries(value), ([condition, nested]) => {
    return targetsOf(nested, subpath, [...conditions, condition]);
  });
};

/**
 * Whether a value of `exports` maps subpaths, an object whose keys all start with `.`, rather than holding the targets
 * of the package itself.
 */
const isSubpathMap = (value: ExportsTree): value is Schema.TreeRecord<null | string> => {
  if (Predicate.isString(value) || Predicate.isNull(value) || Array.isArray<ExportsTree>(value)) {
    return false;
  }

  return Array.every(Record.toEntries(value), ([key]) => {
    return pipe(key, String.startsWith('.'));
  });
};

/**
 * Every target of a manifest's `exports`, in the manifest's order; none when it has no `exports`.
 */
export const packageExports = (value: ExportsTree | undefined): readonly PackageExport[] => {
  if (Predicate.isUndefined(value)) {
    return [];
  }

  if (!isSubpathMap(value)) {
    return targetsOf(value, PACKAGE_SUBPATH, []);
  }

  return Array.flatMap(Record.toEntries(value), ([subpath, nested]) => {
    return targetsOf(nested, subpath, []);
  });
};

/**
 * Every target of a manifest's `imports`, whose keys (`#src/*`) are the subpaths: the subpath is the key as written.
 * None when it has no `imports`.
 */
export const packageImports = (value: ExportsTree | undefined): readonly PackageExport[] => {
  if (Predicate.isUndefined(value) || Predicate.isString(value) || Predicate.isNull(value) || Array.isArray<ExportsTree>(value)) {
    return [];
  }

  return Array.flatMap(Record.toEntries(value), ([subpath, nested]) => {
    return targetsOf(nested, subpath, []);
  });
};
