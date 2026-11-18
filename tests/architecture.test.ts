import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Array, Option } from 'effect';
import { build, type Metafile } from 'esbuild';
import { parseSync } from 'oxc-parser';
import { describe, expect, it } from 'vite-plus/test';

import { classifySource, dependencyViolation, type SourceRole } from '#tooling/architecture.ts';

/**
 * Absolute path of the project root, with a trailing slash.
 */
const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));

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
 * Project-relative paths of every TypeScript module below a directory, excluding declarations.
 */
const sourceModules = (directory: string): string[] => {
  return readdirSync(`${PROJECT_ROOT}${directory}`, { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`;

    if (entry.isDirectory()) {
      return sourceModules(path);
    }

    if (!/\.tsx?$/u.test(entry.name) || entry.name.endsWith('.d.ts')) {
      return [];
    }

    return [path];
  });
};

/**
 * Import graph of the runtime bundles plus the type-only contract modules they do not import.
 */
const buildGraph = async (modules: string[]): Promise<Metafile['inputs']> => {
  const { metafile } = await build({
    absWorkingDir: PROJECT_ROOT,
    bundle: true,
    entryPoints: [...new Set([...ENTRY_POINTS, ...modules])],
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
};

/**
 * Every production module.
 */
const MODULES = sourceModules('src');

/**
 * Resolved import graph of the production modules.
 */
const GRAPH = await buildGraph(MODULES);

/**
 * Production modules in one of the given roles.
 */
const modulesIn = (roles: readonly SourceRole[]) => {
  return MODULES.filter((file) => {
    return Option.exists(classifySource(file), (source) => {
      return roles.includes(source.role);
    });
  });
};

/**
 * Import specifier the architecture rules understand for a resolved graph path.
 */
const specifierOf = (path: string) => {
  if (path.startsWith('src/')) {
    return `@/${path.slice('src/'.length)}`;
  }

  return /node_modules\/(?<name>(?:@[^/]+\/)?[^/]+)\/(?!.*node_modules\/)/u.exec(path)?.groups?.name ?? path;
};

/**
 * Resolved paths a module imports directly.
 */
const dependenciesOf = (file: string) => {
  return (
    GRAPH[file]?.imports.map((dependency) => {
      return dependency.path;
    }) ?? []
  );
};

/**
 * Production modules a module imports directly.
 */
const sourceDependenciesOf = (file: string) => {
  return dependenciesOf(file).filter((path) => {
    return path.startsWith('src/');
  });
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
 * Every production module a module reaches transitively.
 */
const reachableModules = (file: string) => {
  const reached = new Set<string>();
  const pending = [file];

  while (pending.length > 0) {
    for (const dependency of sourceDependenciesOf(pending.pop() ?? '')) {
      if (!reached.has(dependency)) {
        reached.add(dependency);
        pending.push(dependency);
      }
    }
  }

  return [...reached];
};

/**
 * Server-only modules a module reaches transitively.
 */
const reachableServerModules = (file: string) => {
  const reached = new Set(reachableModules(file));

  return modulesIn(SERVER_ONLY_ROLES).filter((module) => {
    return reached.has(module);
  });
};

/**
 * Import chains that lead from a module back to one of its ancestors.
 */
const dependencyCycles = () => {
  const cycles: string[] = [];
  const finished = new Set<string>();

  /**
   * Depth-first walk that records a cycle when it revisits an ancestor.
   */
  const visit = (file: string, ancestors: string[]) => {
    if (ancestors.includes(file)) {
      cycles.push([...ancestors, file].join(' -> '));

      return;
    }

    if (finished.has(file)) {
      return;
    }

    for (const dependency of sourceDependenciesOf(file)) {
      visit(dependency, [...ancestors, file]);
    }

    finished.add(file);
  };

  for (const file of MODULES) {
    visit(file, []);
  }

  return cycles;
};

/**
 * A module's source with every comment blanked out, plus the comments themselves, so prose never counts as code.
 */
const parsedSource = (file: string) => {
  const source = readFileSync(`${PROJECT_ROOT}${file}`, 'utf8');
  const { comments } = parseSync(file, source);

  const code = comments.reduce((text, comment) => {
    return text.slice(0, comment.start) + ' '.repeat(comment.end - comment.start) + text.slice(comment.end);
  }, source);

  return { code, comments };
};

/**
 * Modules whose code, outside comments, matches a pattern.
 */
const modulesWithCode = (files: string[], pattern: RegExp) => {
  return files.filter((file) => {
    return pattern.test(parsedSource(file).code);
  });
};

/**
 * Modules that silence the type checker with a directive comment.
 */
const modulesWithCheckerDirectives = () => {
  return MODULES.filter((file) => {
    return parsedSource(file).comments.some((comment) => {
      return CHECKER_DIRECTIVE.test(comment.value);
    });
  });
};

describe('Architectural boundaries', () => {
  it.each(MODULES)('%s has a layer and hexagonal role', (file) => {
    expect(GRAPH[file], 'The module must be included in the application graph').toBeDefined();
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
