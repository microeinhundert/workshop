import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { build, type Metafile } from 'esbuild';
import { describe, expect, it } from 'vite-plus/test';

type Graph = Metafile['inputs'];

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
// Mirrors SOURCE_LAYERS in vite.config.ts: lowest to highest, each layer may import only itself and lower layers.
const SOURCE_LAYERS = ['shared', 'features/connections', 'features/drafts', 'features/generations', 'features/results', 'app'];
const ENTRY_POINTS = ['src/app/worker.ts', 'src/app/ui/entry.ts', 'src/app/ui/client-components.ts'];
const BROWSER_MODULE = /^src\/(?:.+\/)?ui\//u;
const SERVER_ONLY_MODULE = /^src\/(?:(?:.+\/)?api\/|app\/(?:http|mcp)\/)/u;
const INNER_MODULE = /^src\/(?:.+\/)?(?:model|lib)\//u;
const INFRASTRUCTURE_ACCESS = /\b(?:fetch|Request|Response)\s*\(|\bBUCKET\b|cloudflare:/u;
const NON_EFFECT_CONTROL_FLOW = /\basync\s|\bPromise\b|\bthrow\s|Effect\.run(?:Promise|Sync|Fork)/u;
const CONTRACT_BYPASS = /@ts-(?:ignore|nocheck)|(?:as|:)\s+any\b|as\s+unknown\s+as/u;

const sourceModules = (directory: string): string[] => {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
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

const layerOf = (file: string) => {
  return SOURCE_LAYERS.findIndex((layer) => {
    return file.startsWith(`src/${layer}/`);
  });
};

const packageOf = (path: string) => {
  const installed = /node_modules\/(?<name>(?:@[^/]+\/)?[^/]+)\/(?!.*node_modules\/)/u.exec(path);
  return installed?.groups?.name ?? path;
};

/** Third-party packages a module may use: Effect everywhere, Remix only to render views, image codecs only in adapters. */
const allowedPackages = (file: string) => {
  const packages = ['effect'];
  if (BROWSER_MODULE.test(file) || file.startsWith('src/app/http/')) {
    packages.push('remix');
  }
  if (/^src\/(?:.+\/)?api\//u.test(file)) {
    packages.push('purejsimage');
  }
  if (file === 'src/app/worker.ts') {
    packages.push('studio:assets');
  }
  return packages;
};

const buildGraph = async (modules: string[]): Promise<Graph> => {
  const { metafile } = await build({
    absWorkingDir: PROJECT_ROOT,
    bundle: true,
    // Include type-only contract modules that the runtime bundles do not import.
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

const MODULES = sourceModules(`${PROJECT_ROOT}src`).map((path) => {
  return path.slice(PROJECT_ROOT.length);
});
const GRAPH = await buildGraph(MODULES);

const dependenciesOf = (file: string) => {
  return (
    GRAPH[file]?.imports.map((dependency) => {
      return dependency.path;
    }) ?? []
  );
};

const sourceDependenciesOf = (file: string) => {
  return dependenciesOf(file).filter((path) => {
    return path.startsWith('src/');
  });
};

const higherLayerDependencies = (file: string) => {
  return sourceDependenciesOf(file).filter((dependency) => {
    return layerOf(dependency) > layerOf(file);
  });
};

const disallowedPackages = (file: string) => {
  const allowed = allowedPackages(file);
  return dependenciesOf(file)
    .filter((path) => {
      return !path.startsWith('src/');
    })
    .map(packageOf)
    .filter((name) => {
      return !allowed.includes(name);
    });
};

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

const reachableServerModules = (file: string) => {
  return reachableModules(file).filter((dependency) => {
    return SERVER_ONLY_MODULE.test(dependency);
  });
};

const dependencyCycles = () => {
  const cycles: string[] = [];
  const finished = new Set<string>();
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
  for (const file of Object.keys(GRAPH)) {
    if (file.startsWith('src/')) {
      visit(file, []);
    }
  }
  return cycles;
};

const matchingModules = (files: string[], pattern: RegExp) => {
  return files.filter((file) => {
    return pattern.test(readFileSync(`${PROJECT_ROOT}${file}`, 'utf8'));
  });
};

const BROWSER_MODULES = MODULES.filter((file) => {
  return BROWSER_MODULE.test(file);
});
const INNER_MODULES = MODULES.filter((file) => {
  return INNER_MODULE.test(file);
});

describe('Architectural boundaries', () => {
  it.each(MODULES)('%s imports only its own or lower layers', (file) => {
    expect(GRAPH[file], 'The module must be included in the application graph').toBeDefined();
    expect(layerOf(file)).toBeGreaterThanOrEqual(0);
    expect(higherLayerDependencies(file)).toStrictEqual([]);
    expect(disallowedPackages(file)).toStrictEqual([]);
  });

  it.each(INNER_MODULES)('%s avoids direct infrastructure access', (file) => {
    expect(readFileSync(`${PROJECT_ROOT}${file}`, 'utf8')).not.toMatch(INFRASTRUCTURE_ACCESS);
  });

  it.each(BROWSER_MODULES)('%s never reaches server-only modules', (file) => {
    expect(reachableServerModules(file)).toStrictEqual([]);
  });

  it('keeps inner application programs native to Effect and Result', () => {
    expect(matchingModules(INNER_MODULES, NON_EFFECT_CONTROL_FLOW)).toStrictEqual([]);
  });

  it('does not bypass production TypeScript contracts', () => {
    expect(matchingModules(MODULES, CONTRACT_BYPASS)).toStrictEqual([]);
  });

  it('has no circular dependencies between production modules', () => {
    expect(dependencyCycles()).toStrictEqual([]);
  });
});
