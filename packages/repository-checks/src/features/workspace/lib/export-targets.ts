import type { PackageManifest } from '@microeinhundert/workspaces';
import { Array, Boolean, pipe, Predicate, Record, String } from 'effect';

/**
 * A manifest's `exports` and every value nested in it: a target, `null` that excludes a subpath, a list of fallbacks,
 * or an object of subpaths or conditions.
 */
type ExportsTree = Exclude<PackageManifest['exports'], undefined>;

/**
 * A root configuration such as `./vite.config.ts`, which a tool loads by path.
 */
const ROOT_CONFIGURATION = /^\.\/[^/]+\.config\.ts$/u;

/**
 * Whether a target is TypeScript source, which an entry exports only from a barrel; declarations, builds, JSON and
 * stylesheets are no source.
 */
const isSource = (target: string): boolean => {
  return Boolean.every([/\.(?:ts|tsx|mts|cts)$/u.test(target), !/\.d\.(?:ts|mts|cts)$/u.test(target)]);
};

/**
 * Whether a source target is one an entry may point at: a barrel in `src/app/`, the test helpers, a root
 * configuration or a module in `tooling/`.
 */
const isEntry = (target: string): boolean => {
  return Boolean.some([pipe(target, String.startsWith('./src/app/')), pipe(target, String.startsWith('./tooling/')), target === './tests/helpers/testing.ts', ROOT_CONFIGURATION.test(target)]);
};

/**
 * The targets in one value of `exports` that are source outside an entry.
 */
const strayIn = (value: ExportsTree): readonly string[] => {
  if (Predicate.isString(value)) {
    return Array.filter([value], (target) => {
      return isSource(target) && !isEntry(target);
    });
  }

  if (Predicate.isNull(value)) {
    return [];
  }

  if (Array.isArray<ExportsTree>(value)) {
    return Array.flatMap(value, strayIn);
  }

  return Array.flatMap(Record.values(value), strayIn);
};

/**
 * Every target of a manifest's `exports` that is TypeScript source outside an entry (a barrel in `src/app/`,
 * `tests/helpers/testing.ts`, a root `*.config.ts` or a module in `tooling/`), in the order the manifest lists them;
 * none when it has no `exports`.
 */
export const strayExportTargets = (exports: PackageManifest['exports']): readonly string[] => {
  if (Predicate.isUndefined(exports)) {
    return [];
  }

  return strayIn(exports);
};
