import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Function, HashSet, Match, Option, Order, pipe, Predicate, Record, String } from 'effect';

import { type PackageExport, packageExports, packageImports } from '#src/shared/model/package-exports.ts';

/**
 * The extensions a module of the repository may have.
 */
const MODULE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs', '.jsx'];

/**
 * The source extensions a written JavaScript extension stands for (`./a.js` is `a.ts`).
 */
const SOURCE_OF: readonly (readonly [string, readonly string[]])[] = [
  ['.js', ['.ts', '.tsx']],
  ['.mjs', ['.mts']],
  ['.cjs', ['.cts']],
  ['.jsx', ['.tsx']],
];

/**
 * What the resolution reads of a workspace.
 */
interface PackageMap {
  /**
   * The paths its manifest's `bin` names.
   */
  readonly bin: readonly string[];
  /**
   * Every target of its `exports`.
   */
  readonly exports: readonly PackageExport[];
  /**
   * Its folder relative to the repository root.
   */
  readonly folder: string;
  /**
   * Every target of its `imports`, the `#` subpaths of its own modules.
   */
  readonly imports: readonly PackageExport[];
  /**
   * Its package name.
   */
  readonly name: string;
}

/**
 * What a specifier is resolved against: the paths of the repository's files and its packages.
 */
export interface ResolveScope {
  readonly files: HashSet.HashSet<string>;
  readonly packages: readonly PackageMap[];
}

/**
 * The paths a manifest's `bin` names: its one path, or the paths of its map.
 */
const binTargets = ({ manifest }: Workspace): readonly string[] => {
  const { bin } = manifest;

  if (Predicate.isUndefined(bin)) {
    return [];
  }

  if (Predicate.isString(bin)) {
    return [bin];
  }

  return Record.values(bin);
};

/**
 * The package map of a workspace.
 */
export const packageMap = (workspace: Workspace): PackageMap => {
  return {
    bin: binTargets(workspace),
    exports: packageExports(workspace.manifest.exports),
    folder: workspace.folder,
    imports: packageImports(workspace.manifest.imports),
    name: workspace.name,
  };
};

/**
 * The paths a written module path may stand for with another extension: its source twin (`a.js` is `a.ts`).
 */
const twins = (base: string): readonly string[] => {
  return Array.flatMap(SOURCE_OF, ([written, sources]) => {
    if (!pipe(base, String.endsWith(written))) {
      return [];
    }

    return Array.map(sources, (source) => {
      return pipe(base, String.slice(0, base.length - written.length), String.concat(source));
    });
  });
};

/**
 * The paths a written module path may stand for: itself, its source twin, itself with each extension, and the index of
 * the folder it names.
 */
const candidates = (base: string): readonly string[] => {
  return [
    base,
    ...twins(base),
    ...Array.map(MODULE_EXTENSIONS, (extension) => {
      return pipe(base, String.concat(extension));
    }),
    ...Array.map(MODULE_EXTENSIONS, (extension) => {
      return pipe(base, String.concat('/index'), String.concat(extension));
    }),
  ];
};

/**
 * The file a written module path names, if the repository has one.
 */
const existingFile = (scope: ResolveScope, base: string): readonly string[] => {
  return pipe(
    candidates(base),
    Array.findFirst((path) => {
      return HashSet.has(scope.files, path);
    }),
    Option.toArray,
  );
};

/**
 * Adds a segment to a path's segments: `.` and empty ones change nothing, `..` drops the last one.
 */
const withSegment = (segments: readonly string[], segment: string): readonly string[] => {
  return Match.value(segment).pipe(
    Match.whenOr('', '.', Function.constant(segments)),
    Match.when('..', () => {
      return Array.dropRight(segments, 1);
    }),
    Match.orElse(() => {
      return Array.append(segments, segment);
    }),
  );
};

/**
 * The path of a relative one written in a folder, with its `.` and `..` segments resolved (the paths are the
 * repository's, always `/` separated).
 */
const joinPath = (folder: string, relative: string): string => {
  return pipe(`${folder}/${relative}`, String.split('/'), Array.reduce(Array.empty<string>(), withSegment), Array.join('/'));
};

/**
 * The folder of a file, relative to the repository root.
 */
const folderOf = (file: string): string => {
  return pipe(file, String.split('/'), Array.dropRight(1), Array.join('/'));
};

/**
 * The file the target of a package's map names, relative to the package's folder.
 */
const targetFiles = (scope: ResolveScope, folder: string, target: string): readonly string[] => {
  return existingFile(scope, joinPath(folder, target));
};

/**
 * What the `*` between a prefix and a suffix stands for in a specifier, or none when the specifier lacks either.
 */
const starSubstitution = (prefix: string, suffix: string, specifier: string): Option.Option<string> => {
  if (specifier.length < prefix.length + suffix.length) {
    return Option.none();
  }

  if (!pipe(specifier, String.startsWith(prefix))) {
    return Option.none();
  }

  if (!pipe(specifier, String.endsWith(suffix))) {
    return Option.none();
  }

  return Option.some(pipe(specifier, String.slice(prefix.length, specifier.length - suffix.length)));
};

/**
 * What a `*` of a subpath key stands for in a specifier, or none when the key does not match it. An exact key matches
 * with nothing substituted.
 */
const substitutionOf = (key: string, specifier: string): Option.Option<string> => {
  if (key === specifier) {
    return Option.some('');
  }

  return pipe(
    key,
    String.indexOf('*'),
    Option.flatMap((star) => {
      return starSubstitution(pipe(key, String.slice(0, star)), pipe(key, String.slice(star + 1)), specifier);
    }),
  );
};

/**
 * The files the entries of a map of a package folder reach for a specifier: each entry whose subpath key matches it.
 */
const reachedBy = (scope: ResolveScope, folder: string, entries: readonly PackageExport[]) => {
  return (specifier: string): readonly string[] => {
    return Array.flatMap(entries, ({ subpath, target }) => {
      return pipe(
        substitutionOf(subpath, specifier),
        Option.toArray,
        Array.flatMap((substitution) => {
          return targetFiles(scope, folder, pipe(target, String.replaceAll('*', substitution)));
        }),
      );
    });
  };
};

/**
 * The package a file belongs to: the one with the longest folder that holds it.
 */
const packageOf = (scope: ResolveScope, file: string): Option.Option<PackageMap> => {
  return pipe(
    scope.packages,
    Array.filter(({ folder }) => {
      return pipe(file, String.startsWith(`${folder}/`));
    }),
    Array.sortWith((owner) => {
      return -owner.folder.length;
    }, Order.Number),
    Array.head,
  );
};

/**
 * The files a `#` subpath import of a file names, through the `imports` of the package the file belongs to.
 */
const subpathImport = (scope: ResolveScope, importer: string, specifier: string): readonly string[] => {
  return pipe(
    packageOf(scope, importer),
    Option.toArray,
    Array.flatMap((owner) => {
      return reachedBy(scope, owner.folder, owner.imports)(specifier);
    }),
    Array.dedupe,
  );
};

/**
 * The files a workspace package name, with an optional subpath, names, through the package's `exports`.
 */
const packageImport = (scope: ResolveScope, specifier: string): readonly string[] => {
  return pipe(
    scope.packages,
    Array.filter(({ name }) => {
      return specifier === name || pipe(specifier, String.startsWith(`${name}/`));
    }),
    Array.flatMap((owner) => {
      return reachedBy(scope, owner.folder, owner.exports)(`.${pipe(specifier, String.slice(owner.name.length))}`);
    }),
    Array.dedupe,
  );
};

/**
 * The files a specifier written in a file names: a relative path, a `#` subpath import of the file's package, or a
 * workspace package name with an optional subpath. A package that is not a workspace names no file.
 */
export const resolveSpecifier = (scope: ResolveScope, importer: string, specifier: string): readonly string[] => {
  if (pipe(specifier, String.startsWith('.'))) {
    return existingFile(scope, joinPath(folderOf(importer), specifier));
  }

  if (pipe(specifier, String.startsWith('#'))) {
    return subpathImport(scope, importer, specifier);
  }

  return packageImport(scope, specifier);
};

/**
 * The files a package publishes: the targets of its `exports` that name a file, and its `bin` paths.
 */
export const publishedFiles = (scope: ResolveScope, owner: PackageMap): readonly string[] => {
  const targets = [
    ...Array.map(owner.exports, ({ target }) => {
      return target;
    }),
    ...owner.bin,
  ];

  return Array.dedupe(
    Array.flatMap(targets, (target) => {
      return targetFiles(scope, owner.folder, target);
    }),
  );
};
