import { Array, Function, HashMap, HashSet, Option, pipe } from 'effect';

import { ALL_NAMES, type ModuleScan } from '#src/features/exports/model/module-scan.ts';

/**
 * A module of the repository with its scan, whether it is a test, and every specifier it writes resolved to files.
 */
export interface LinkedModule {
  readonly isTest: boolean;
  readonly path: string;
  readonly scan: ModuleScan;
  readonly targets: (specifier: string) => readonly string[];
}

/**
 * How an export is used: only by tests, or by nothing.
 */
type ExportKind = 'test-only' | 'unused';

/**
 * An export that no module outside its own file imports, or that only tests import.
 */
export interface ExportUsage {
  readonly file: string;
  readonly kind: ExportKind;
  readonly name: string;
}

/**
 * An export of a module: a file and a name.
 */
interface Node {
  readonly file: string;
  readonly name: string;
}

/**
 * An export that something reaches, from a test or not.
 */
interface Reaching extends Node {
  readonly byTest: boolean;
}

/**
 * The modules by path.
 */
type Modules = HashMap.HashMap<string, LinkedModule>;

/**
 * The key of a reached export in the reached set.
 */
const keyOf = ({ byTest, file, name }: Reaching): string => {
  return `${byTest ? 'test' : 'prod'}\u0000${file}\u0000${name}`;
};

/**
 * The files a module re-exports in full (`export * from`).
 */
const starTargets = (module: LinkedModule): readonly string[] => {
  return Array.flatMap(module.scan.stars, (specifier) => {
    return module.targets(specifier);
  });
};

/**
 * The names a module itself exports: what it declares and what it re-exports by name.
 */
const ownNames = (module: LinkedModule): readonly string[] => {
  return Array.dedupe([
    ...module.scan.declared,
    ...Array.map(module.scan.reExports, ({ exported }) => {
      return exported;
    }),
  ]);
};

/**
 * The modules a module re-exports in full, at any depth, after the files of `visited`: each once, however many paths
 * of `export *` lead to it, and a cycle ends at a module already visited.
 */
const starClosure = (modules: Modules, file: string, visited: HashSet.HashSet<string>): HashSet.HashSet<string> => {
  if (HashSet.has(visited, file)) {
    return visited;
  }

  return pipe(
    HashMap.get(modules, file),
    Option.match({
      onNone: Function.constant(visited),
      onSome: (module) => {
        return Array.reduce(starTargets(module), HashSet.add(visited, file), (state, target) => {
          return starClosure(modules, target, state);
        });
      },
    }),
  );
};

/**
 * The names a module exports: its own and those of the modules it re-exports in full, at any depth, but their
 * defaults, which `export *` never re-exports.
 */
const exportedNames = (modules: Modules, module: LinkedModule): readonly string[] => {
  const starred = pipe(
    starClosure(modules, module.path, HashSet.empty()),
    HashSet.remove(module.path),
    Array.fromIterable,
    Array.flatMap((file) => {
      return pipe(HashMap.get(modules, file), Option.toArray, Array.flatMap(ownNames));
    }),
    Array.filter((name) => {
      return name !== 'default';
    }),
  );

  return Array.dedupe([...ownNames(module), ...starred]);
};

/**
 * The exports a use of a name reaches further: the module a re-export of the name comes from, or, for a name the module
 * does not declare, the modules it re-exports in full.
 */
const forwards = (module: LinkedModule, name: string): readonly Node[] => {
  const reExported = Array.flatMap(module.scan.reExports, (reExport) => {
    if (reExport.exported !== name) {
      return [];
    }

    return Array.map(module.targets(reExport.specifier), (file): Node => {
      return {
        file,
        name: reExport.imported,
      };
    });
  });

  if (Array.isReadonlyArrayNonEmpty(reExported) || Array.contains(module.scan.declared, name) || name === 'default') {
    return reExported;
  }

  return Array.map(starTargets(module), (file): Node => {
    return {
      file,
      name,
    };
  });
};

/**
 * Marks an export as reached by a test or not, and everything that reaches through it. A use of every name marks each
 * name the module exports.
 */
const reach = (modules: Modules, reached: HashSet.HashSet<string>, node: Reaching): HashSet.HashSet<string> => {
  const module = HashMap.get(modules, node.file);

  if (Option.isNone(module)) {
    return reached;
  }

  if (node.name === ALL_NAMES) {
    return Array.reduce(exportedNames(modules, module.value), reached, (state, name) => {
      return reach(modules, state, {
        ...node,
        name,
      });
    });
  }

  if (HashSet.has(reached, keyOf(node))) {
    return reached;
  }

  return Array.reduce(forwards(module.value, node.name), HashSet.add(reached, keyOf(node)), (state, next) => {
    return reach(modules, state, {
      ...next,
      byTest: node.byTest,
    });
  });
};

/**
 * What the imports of a module reach: each name it imports from another file.
 */
const importSeeds = (module: LinkedModule): readonly Reaching[] => {
  return Array.flatMap(module.scan.imports, ({ name, specifier }) => {
    return Array.flatMap(module.targets(specifier), (file): readonly Reaching[] => {
      if (file === module.path) {
        return [];
      }

      return [
        {
          byTest: module.isTest,
          file,
          name,
        },
      ];
    });
  });
};

/**
 * The exports every import of the repository reaches, and every export of a root, which the outside reaches.
 */
const reachedExports = (modules: Modules, roots: readonly string[]): HashSet.HashSet<string> => {
  const rootSeeds = Array.map(roots, (file): Reaching => {
    return {
      byTest: false,
      file,
      name: ALL_NAMES,
    };
  });

  const imported = pipe(modules, HashMap.values, Array.fromIterable, Array.flatMap(importSeeds));

  return Array.reduce([...imported, ...rootSeeds], HashSet.empty<string>(), (state, seed) => {
    return reach(modules, state, seed);
  });
};

/**
 * The usage of one export of a file: none when a module that is not a test imports it.
 */
const usageOf = (reached: HashSet.HashSet<string>, file: string, name: string): readonly ExportUsage[] => {
  /**
   * Whether the export is reached by a module that is (or is not) a test.
   */
  const isReachedBy = (byTest: boolean): boolean => {
    return HashSet.has(
      reached,
      keyOf({
        byTest,
        file,
        name,
      }),
    );
  };

  if (isReachedBy(false)) {
    return [];
  }

  const kind: ExportKind = isReachedBy(true) ? 'test-only' : 'unused';

  return [
    {
      file,
      kind,
      name,
    },
  ];
};

/**
 * The exports of the subject modules that no module outside their own file imports, or that only tests import, in the
 * order of the subjects and of the names each declares. An import reaches an export through the re-exports in between,
 * and a root (an entry the package publishes) reaches every export it has.
 */
export const exportUsages = (modules: readonly LinkedModule[], roots: readonly string[], subjects: readonly string[]): readonly ExportUsage[] => {
  const byPath: Modules = HashMap.fromIterable(
    Array.map(modules, (module): readonly [string, LinkedModule] => {
      return [module.path, module];
    }),
  );

  const reached = reachedExports(byPath, roots);

  return Array.flatMap(subjects, (file) => {
    return pipe(
      HashMap.get(byPath, file),
      Option.toArray,
      Array.flatMap(ownNames),
      Array.flatMap((name) => {
        return usageOf(reached, file, name);
      }),
    );
  });
};
