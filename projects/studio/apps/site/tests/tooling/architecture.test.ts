import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { classifySource, dependencyViolation, workspaceRole } from '@microeinhundert/architecture-lint/dependency-violation';
import { Array, Duration, Effect, FileSystem, Function, HashMap, HashSet, Layer, MutableHashSet, Option, Path, pipe, Record, Schema, String } from 'effect';
import { Url } from 'effect/http';
import { parseSync } from 'oxc-parser';

import { type AnalyzedProject, isProductionPath, Project, projectLayer, workspaceSpecifierOf } from '#tests/helpers/production-project.ts';
import { SITE_ARCHITECTURE, type SourceRole } from '#tooling/architecture.ts';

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
 * How long the suite waits for the project to load. Bundling every production module takes a couple of seconds
 * alone, but well past Vitest's 10-second hook default on a two-core CI runner that is importing other suites.
 */
const PROJECT_LOAD_TIMEOUT = Duration.minutes(2);

/**
 * Package name in a resolved `node_modules` path, from its innermost `node_modules` folder.
 */
const PACKAGE_PATH = /node_modules\/(?<name>(?:@[^/]+\/)?[^/]+)\/(?!.*node_modules\/)/u;

/**
 * The part of the Site's manifest that names the packages it runs on.
 */
const SiteManifestSchema = Schema.Struct({
  dependencies: Schema.Record(Schema.String, Schema.String),
});

/**
 * Runtime dependencies of the Site that the architecture gives a role, read from its manifest.
 */
const roledDependencies = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString('../../package.json', import.meta.url));
  const manifestPath = yield* path.fromFileUrl(url);
  const text = yield* fileSystem.readFileString(manifestPath);
  const manifest = yield* Schema.decodeEffect(Schema.fromJsonString(SiteManifestSchema))(text);

  return Array.filter(Record.keys(manifest.dependencies), (name) => {
    return Option.isSome(workspaceRole(SITE_ARCHITECTURE, name));
  });
});

/**
 * Import specifier the architecture rules understand for a resolved graph path.
 */
const specifierOf = (project: AnalyzedProject, path: string) => {
  if (pipe(path, String.startsWith('src/'))) {
    return `#src/${pipe(path, String.slice('src/'.length))}`;
  }

  const workspaceSpecifier = workspaceSpecifierOf(project, path);

  if (Option.isSome(workspaceSpecifier)) {
    return workspaceSpecifier.value;
  }

  return pipe(
    path,
    String.match(PACKAGE_PATH),
    Option.flatMapNullishOr((match) => {
      return match.groups?.name;
    }),
    Option.getOrElse(Function.constant(path)),
  );
};

/**
 * Hexagonal role of a production module: from its path in the Site's `src`, or from its package specifier for a module
 * of a workspace package. None when the architecture gives it no role.
 */
const roleOfModule = (project: AnalyzedProject, file: string): Option.Option<SourceRole> => {
  if (pipe(file, String.startsWith('src/'))) {
    return Option.map(classifySource(SITE_ARCHITECTURE, file), (source) => {
      return source.role;
    });
  }

  return workspaceRole(SITE_ARCHITECTURE, specifierOf(project, file));
};

/**
 * Production modules in one of the given roles.
 */
const modulesIn = (project: AnalyzedProject, roles: readonly SourceRole[]) => {
  return Array.filter(project.modules, (file) => {
    return Option.exists(roleOfModule(project, file), (role) => {
      return Array.contains(roles, role);
    });
  });
};

/**
 * Resolved paths a module imports directly.
 */
const dependenciesOf = (project: AnalyzedProject, file: string) => {
  return Option.match(Record.get(project.graph, file), {
    onNone: Function.constant([]),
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
    return Array.filter(dependenciesOf(project, file), isProductionPath(project));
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
        return dependencyViolation(SITE_ARCHITECTURE, file, specifierOf(project, path));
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
  const discovered = pipe(
    pending,
    Array.flatMap(sourceDependenciesOf(project)),
    Array.filter((dependency) => {
      return !HashSet.has(reached, dependency);
    }),
    Array.dedupe,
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
    return pipe(text, String.slice(0, comment.start), String.concat(pipe(' ', String.repeat(comment.end - comment.start))), String.concat(pipe(text, String.slice(comment.end))));
  });

  return {
    code,
    comments,
  };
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

layer(Layer.merge(projectLayer, NodeServices.layer), {
  timeout: PROJECT_LOAD_TIMEOUT,
})('Architectural boundaries', (it) => {
  it.effect('gives every production module a place in the application graph and a hexagonal role', () => {
    return Effect.gen(function* () {
      const project = yield* Project;

      const ungraphed = Array.filter(project.modules, (file) => {
        return !Record.has(project.graph, file);
      });

      const unclassified = Array.filter(project.modules, (file) => {
        return Option.isNone(roleOfModule(project, file));
      });

      assert.isNotEmpty(project.modules);
      assert.deepStrictEqual(ungraphed, []);
      assert.deepStrictEqual(unclassified, []);
    });
  });

  it.effect('analyses every package the Site depends on that the architecture gives a role', () => {
    return Effect.gen(function* () {
      const project = yield* Project;
      const dependencies = yield* roledDependencies;

      const unanalysed = Array.filter(dependencies, (name) => {
        return !Array.some(project.modules, (file) => {
          return pipe(specifierOf(project, file), String.startsWith(`${name}/`));
        });
      });

      assert.isNotEmpty(dependencies);
      assert.deepStrictEqual(unanalysed, []);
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
