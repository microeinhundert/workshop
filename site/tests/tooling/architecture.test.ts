import { NodeServices } from '@effect/platform-node';
import { Array, Effect, FileSystem, HashMap, HashSet, MutableHashSet, Option, Path, Record, String } from 'effect';
import type { Metafile } from 'esbuild';
import { parseSync } from 'oxc-parser';
import { describe, expect, it } from 'vite-plus/test';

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
 * The analyzed project; `it.each` needs the module list while the suite is collected.
 */
const PROJECT = await Effect.runPromise(loadProject.pipe(Effect.provide(NodeServices.layer)));

/**
 * Every production module.
 */
const MODULES = PROJECT.modules;

/**
 * Production modules in one of the given roles.
 */
const modulesIn = (roles: readonly SourceRole[]) => {
  return Array.filter(MODULES, (file) => {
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
const dependenciesOf = (file: string) => {
  return Option.match(Record.get(PROJECT.graph, file), {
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
const sourceDependenciesOf = (file: string) => {
  return Array.filter(dependenciesOf(file), String.startsWith('src/'));
};

/**
 * Layer and role violations of a module's direct imports, as `tooling/architecture.ts` explains them.
 */
const violationsOf = (file: string) => {
  return Array.getSomes(
    Array.map(dependenciesOf(file), (path) => {
      return dependencyViolation(file, specifierOf(path));
    }),
  );
};

/**
 * Breadth-first walk from the pending modules that collects every module not reached before.
 */
const reachFrom = (pending: readonly string[], reached: HashSet.HashSet<string>): HashSet.HashSet<string> => {
  const discovered = Array.dedupe(
    Array.filter(Array.flatMap(pending, sourceDependenciesOf), (dependency) => {
      return !HashSet.has(reached, dependency);
    }),
  );

  if (Array.isReadonlyArrayEmpty(discovered)) {
    return reached;
  }

  return reachFrom(discovered, HashSet.union(reached, HashSet.fromIterable(discovered)));
};

/**
 * Every production module a module reaches transitively.
 */
const reachableModules = (file: string) => {
  return reachFrom([file], HashSet.empty());
};

/**
 * Server-only modules a module reaches transitively.
 */
const reachableServerModules = (file: string) => {
  const reached = reachableModules(file);

  return Array.filter(modulesIn(SERVER_ONLY_ROLES), (module) => {
    return HashSet.has(reached, module);
  });
};

/**
 * Import chains that lead from a module back to one of its ancestors.
 */
const dependencyCycles = () => {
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

    const cycles = Array.flatMap(sourceDependenciesOf(file), (dependency) => {
      return visit(dependency, Array.append(ancestors, file));
    });

    MutableHashSet.add(finished, file);

    return cycles;
  };

  return Array.flatMap(MODULES, (file) => {
    return visit(file, []);
  });
};

/**
 * A module's source with every comment blanked out, plus the comments themselves, so prose never counts as code.
 */
const parsedSource = (file: string) => {
  const source = Option.getOrThrow(HashMap.get(PROJECT.sources, file));
  const { comments } = parseSync(file, source);

  const code = Array.reduce(comments, source, (text, comment) => {
    return `${String.slice(0, comment.start)(text)}${String.repeat(comment.end - comment.start)(' ')}${String.slice(comment.end)(text)}`;
  });

  return { code, comments };
};

/**
 * Modules whose code, outside comments, matches a pattern.
 */
const modulesWithCode = (files: readonly string[], pattern: RegExp) => {
  return Array.filter(files, (file) => {
    return pattern.test(parsedSource(file).code);
  });
};

/**
 * Modules that silence the type checker with a directive comment.
 */
const modulesWithCheckerDirectives = () => {
  return Array.filter(MODULES, (file) => {
    return Array.some(parsedSource(file).comments, (comment) => {
      return CHECKER_DIRECTIVE.test(comment.value);
    });
  });
};

describe('Architectural boundaries', () => {
  it.each(MODULES)('%s has a layer and hexagonal role', (file) => {
    expect(Option.isSome(Record.get(PROJECT.graph, file)), 'The module must be included in the application graph').toBe(true);
    expect(Option.isSome(classifySource(file))).toBe(true);
  });

  it.each(MODULES)('%s imports only the layers, roles and packages its role allows', (file) => {
    expect(violationsOf(file)).toStrictEqual([]);
  });

  it.each(modulesIn(INNER_ROLES))('%s avoids direct infrastructure access', (file) => {
    expect(parsedSource(file).code).not.toMatch(INFRASTRUCTURE_ACCESS);
  });

  it.each(modulesIn(['presentation']))('%s never reaches server-only modules', (file) => {
    expect(reachableServerModules(file)).toStrictEqual([]);
  });

  it('keeps inner application programs native to Effect and Result', () => {
    expect(modulesWithCode(modulesIn(INNER_ROLES), NON_EFFECT_CONTROL_FLOW)).toStrictEqual([]);
  });

  it('does not bypass production TypeScript contracts with casts', () => {
    expect(modulesWithCode(MODULES, CONTRACT_BYPASS)).toStrictEqual([]);
  });

  it('does not silence the production type checker', () => {
    expect(modulesWithCheckerDirectives()).toStrictEqual([]);
  });

  it('has no circular dependencies between production modules', () => {
    expect(dependencyCycles()).toStrictEqual([]);
  });
});

describe('Architecture rules', () => {
  it.each([
    ['src/shared/rpc/studio-rpcs.ts', '@/features/generations/model/gallery-views'],
    ['src/shared/rpc/studio-rpcs.ts', '@/shared/model/studio-failures'],
    ['src/features/connections/ui/connection.tsx', '@/shared/rpc/studio-rpcs'],
    ['src/app/rpc/rpc-handlers.ts', '@/shared/rpc/studio-rpcs'],
    ['src/app/views/page-hydration.ts', '@/shared/rpc/studio-queries'],
    ['src/app/views/view-links.ts', '@/shared/routes/studio-routes'],
  ])('lets %s import %s', (source, specifier) => {
    expect(dependencyViolation(source, specifier)).toStrictEqual(Option.none());
  });

  it.each([
    ['src/shared/rpc/studio-rpcs.ts', '@/features/generations/lib/generation-service'],
    ['src/shared/rpc/studio-rpcs.ts', '@/shared/routes/studio-routes'],
    ['src/shared/rpc/studio-rpcs.ts', 'remix/component'],
    ['src/shared/routes/studio-routes.ts', '@/features/generations/model/gallery-views'],
    ['src/features/generations/model/gallery-views.ts', '@/shared/rpc/studio-rpcs'],
  ])('keeps %s from importing %s', (source, specifier) => {
    expect(Option.isSome(dependencyViolation(source, specifier))).toBe(true);
  });

  it('classifies the RPC contract as a contract and the RPC server as inbound', () => {
    expect([classifySource('src/shared/rpc/studio-rpcs.ts'), classifySource('src/app/rpc/rpc-server.ts')]).toStrictEqual([Option.some({ layer: 0, role: 'contract' }), Option.some({ layer: 5, role: 'inbound' })]);
  });
});
