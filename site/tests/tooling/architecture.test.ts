import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Context, Effect, FileSystem, HashMap, HashSet, Layer, MutableHashSet, Option, Path, Record, String } from 'effect';
import type { Metafile } from 'esbuild';
import { parseSync } from 'oxc-parser';

import { esbuild } from '#scripts/lib/esbuild.ts';
import { classifySource, dependencyViolation, type SourceRole } from '#tooling/architecture.ts';

/**
 * Runtime bundles whose graphs together reach every production module.
 */
const ENTRY_POINTS = ['src/app/worker.ts', 'src/app/ui/entry.ts', 'src/app/ui/client-components.ts'];

/**
 * Roles that form the inside of the hexagon and must stay free of infrastructure.
 */
const INNER_ROLES: readonly SourceRole[] = ['application', 'domain', 'kernel'];

/**
 * Roles whose modules may only run on the server.
 */
const SERVER_ONLY_ROLES: readonly SourceRole[] = ['inbound', 'outbound'];

/**
 * Code that reaches platform infrastructure directly.
 */
const INFRASTRUCTURE_ACCESS = /\b(?:fetch|Request|Response)\s*\(|\bBUCKET\b|cloudflare:/u;

/**
 * Control flow that escapes Effect and Result.
 */
const NON_EFFECT_CONTROL_FLOW = /\basync\s|\bPromise\b|\bthrow\s|Effect\.run(?:Promise|Sync|Fork)/u;

/**
 * Casts that bypass the TypeScript contracts.
 */
const CONTRACT_BYPASS = /(?:as|:)\s+any\b|as\s+unknown\s+as/u;

/**
 * Compiler directives that silence type checking.
 */
const CHECKER_DIRECTIVE = /^\s*@ts-(?:ignore|nocheck)/u;

/**
 * Whether a project path names a TypeScript module rather than a declaration file.
 */
const isSourceModule = (path: string) => {
  return /\.tsx?$/u.test(path) && !String.endsWith('.d.ts')(path);
};

/**
 * Project-relative paths of every TypeScript module below `src`, excluding declarations, in sorted order.
 */
const sourceModules = Effect.fn('sourceModules')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(path.resolve(root, 'src'), { recursive: true });

  const paths = Array.map(entries, (entry) => {
    return `src/${entry}`;
  });

  const modules = Array.filter(paths, isSourceModule);

  return Array.sort(modules, String.Order);
});

/**
 * Import graph of the runtime bundles plus the type-only contract modules they do not import.
 */
const buildGraph = Effect.fn('buildGraph')(function* (root: string, modules: readonly string[]) {
  const { metafile } = yield* esbuild({
    absWorkingDir: root,
    bundle: true,
    entryPoints: Array.dedupe(Array.appendAll(ENTRY_POINTS, modules)),
    external: ['studio:assets'],
    format: 'esm',
    jsx: 'automatic',
    jsxImportSource: 'remix/component',
    metafile: true,
    outdir: 'architecture-check',
    platform: 'neutral',
    tsconfig: 'tsconfig.app.json',
    write: false,
  });

  return metafile.inputs;
});

/**
 * Source text of every module, read once up front so tests inspect code synchronously.
 */
const readSources = Effect.fn('readSources')(function* (root: string, modules: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const sources = yield* Effect.forEach(
    modules,
    (file) => {
      return Effect.map(fileSystem.readFileString(path.resolve(root, file)), (source) => {
        return [file, source] as const;
      });
    },
    { concurrency: 'unbounded' },
  );

  return HashMap.fromIterable(sources);
});

/**
 * Production modules, their resolved import graph and their source text.
 */
const loadProject = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* path.fromFileUrl(new URL('../..', import.meta.url));
  const modules = yield* sourceModules(root);
  const graph: Metafile['inputs'] = yield* buildGraph(root, modules);
  const sources = yield* readSources(root, modules);

  return { graph, modules, sources };
});

/**
 * The analyzed production code.
 */
type AnalyzedProject = Effect.Success<typeof loadProject>;

/**
 * The analyzed production code, loaded once for every check of the suite.
 */
class Project extends Context.Service<Project, AnalyzedProject>()('flux-person-compose-studio/tests/tooling/architecture.test/Project') {}

/**
 * Loads the project from disk with Node's file system.
 */
const projectLayer = Layer.effect(Project, loadProject).pipe(Layer.provide(NodeServices.layer));

/**
 * How long the suite waits for the project to load. Bundling every production module takes a couple of seconds
 * alone, but well past Vitest's 10-second hook default on a two-core CI runner that is importing other suites.
 */
const PROJECT_LOAD_TIMEOUT = '2 minutes';

/**
 * Production modules in one of the given roles.
 */
const modulesIn = (project: AnalyzedProject, roles: readonly SourceRole[]) => {
  return Array.filter(project.modules, (file) => {
    return Option.exists(classifySource(file), (source) => {
      return Array.contains(roles, source.role);
    });
  });
};

/**
 * Package name in a resolved `node_modules` path, from its innermost `node_modules` folder.
 */
const PACKAGE_PATH = /node_modules\/(?<name>(?:@[^/]+\/)?[^/]+)\/(?!.*node_modules\/)/u;

/**
 * Import specifier the architecture rules understand for a resolved graph path.
 */
const specifierOf = (path: string) => {
  if (String.startsWith('src/')(path)) {
    return `@/${String.slice('src/'.length)(path)}`;
  }

  return String.match(PACKAGE_PATH)(path).pipe(
    Option.flatMapNullishOr((match) => {
      return match.groups?.name;
    }),
    Option.getOrElse(() => {
      return path;
    }),
  );
};

/**
 * Resolved paths a module imports directly.
 */
const dependenciesOf = (project: AnalyzedProject, file: string) => {
  return Option.match(Record.get(project.graph, file), {
    onNone: () => {
      return [];
    },
    onSome: (input) => {
      return Array.map(input.imports, (dependency) => {
        return dependency.path;
      });
    },
  });
};

/**
 * Production modules a module imports directly.
 */
const sourceDependenciesOf = (project: AnalyzedProject) => {
  return (file: string) => {
    return Array.filter(dependenciesOf(project, file), String.startsWith('src/'));
  };
};

/**
 * Layer and role violations of a module's direct imports, as `tooling/architecture.ts` explains them, each
 * prefixed with the importing module.
 */
const violationsOf = (project: AnalyzedProject) => {
  return (file: string) => {
    const violations = Array.getSomes(
      Array.map(dependenciesOf(project, file), (path) => {
        return dependencyViolation(file, specifierOf(path));
      }),
    );

    return Array.map(violations, (violation) => {
      return `${file}: ${violation}`;
    });
  };
};

/**
 * Breadth-first walk from the pending modules that collects every module not reached before.
 */
const reachFrom = (project: AnalyzedProject, pending: readonly string[], reached: HashSet.HashSet<string>): HashSet.HashSet<string> => {
  const discovered = Array.dedupe(
    Array.filter(Array.flatMap(pending, sourceDependenciesOf(project)), (dependency) => {
      return !HashSet.has(reached, dependency);
    }),
  );

  if (Array.isReadonlyArrayEmpty(discovered)) {
    return reached;
  }

  return reachFrom(project, discovered, HashSet.union(reached, HashSet.fromIterable(discovered)));
};

/**
 * Server-only modules a module reaches transitively, each as an import path from the module.
 */
const reachedServerModules = (project: AnalyzedProject) => {
  return (file: string) => {
    const reached = reachFrom(project, [file], HashSet.empty());

    const servers = Array.filter(modulesIn(project, SERVER_ONLY_ROLES), (module) => {
      return HashSet.has(reached, module);
    });

    return Array.map(servers, (server) => {
      return `${file} -> ${server}`;
    });
  };
};

/**
 * Import chains that lead from a module back to one of its ancestors.
 */
const dependencyCycles = (project: AnalyzedProject) => {
  const finished = MutableHashSet.empty<string>();

  /**
   * Depth-first walk that returns the cycles found when it revisits an ancestor.
   */
  const visit = (file: string, ancestors: readonly string[]): readonly string[] => {
    if (Array.contains(ancestors, file)) {
      return [Array.join(Array.append(ancestors, file), ' -> ')];
    }

    if (MutableHashSet.has(finished, file)) {
      return [];
    }

    const cycles = Array.flatMap(sourceDependenciesOf(project)(file), (dependency) => {
      return visit(dependency, Array.append(ancestors, file));
    });

    MutableHashSet.add(finished, file);

    return cycles;
  };

  return Array.flatMap(project.modules, (file) => {
    return visit(file, []);
  });
};

/**
 * A module's source with every comment blanked out, plus the comments themselves, so prose never counts as code.
 */
const parsedSource = (project: AnalyzedProject, file: string) => {
  const source = Option.getOrThrow(HashMap.get(project.sources, file));
  const { comments } = parseSync(file, source);

  const code = Array.reduce(comments, source, (text, comment) => {
    return `${String.slice(0, comment.start)(text)}${String.repeat(comment.end - comment.start)(' ')}${String.slice(comment.end)(text)}`;
  });

  return { code, comments };
};

/**
 * Modules whose code, outside comments, matches a pattern.
 */
const modulesWithCode = (project: AnalyzedProject, files: readonly string[], pattern: RegExp) => {
  return Array.filter(files, (file) => {
    return pattern.test(parsedSource(project, file).code);
  });
};

/**
 * Modules that silence the type checker with a directive comment.
 */
const modulesWithCheckerDirectives = (project: AnalyzedProject) => {
  return Array.filter(project.modules, (file) => {
    return Array.some(parsedSource(project, file).comments, (comment) => {
      return CHECKER_DIRECTIVE.test(comment.value);
    });
  });
};

layer(projectLayer, { timeout: PROJECT_LOAD_TIMEOUT })('Architectural boundaries', (it) => {
  it.effect('gives every production module a place in the application graph and a hexagonal role', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const ungraphed = Array.filter(project.modules, (file) => {
        return !Record.has(project.graph, file);
      });

      const unclassified = Array.filter(project.modules, (file) => {
        return Option.isNone(classifySource(file));
      });

      assert.isNotEmpty(project.modules);
      assert.deepStrictEqual(ungraphed, []);
      assert.deepStrictEqual(unclassified, []);
    });
  });

  it.effect('lets each module import only the layers, roles and packages its role allows', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const violations = Array.flatMap(project.modules, violationsOf(project));

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('keeps the inner roles free of direct infrastructure access', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const offenders = modulesWithCode(project, modulesIn(project, INNER_ROLES), INFRASTRUCTURE_ACCESS);

      assert.deepStrictEqual(offenders, []);
    });
  });

  it.effect('keeps presentation modules from reaching server-only modules', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const reached = Array.flatMap(modulesIn(project, ['presentation']), reachedServerModules(project));

      assert.deepStrictEqual(reached, []);
    });
  });

  it.effect('keeps inner application programs native to Effect and Result', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const offenders = modulesWithCode(project, modulesIn(project, INNER_ROLES), NON_EFFECT_CONTROL_FLOW);

      assert.deepStrictEqual(offenders, []);
    });
  });

  it.effect('does not bypass production TypeScript contracts with casts', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const offenders = modulesWithCode(project, project.modules, CONTRACT_BYPASS);

      assert.deepStrictEqual(offenders, []);
    });
  });

  it.effect('does not silence the production type checker', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const offenders = modulesWithCheckerDirectives(project);

      assert.deepStrictEqual(offenders, []);
    });
  });

  it.effect('has no circular dependencies between production modules', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const cycles = dependencyCycles(project);

      assert.deepStrictEqual(cycles, []);
    });
  });
});
