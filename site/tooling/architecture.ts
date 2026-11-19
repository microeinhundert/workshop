import { Array, HashMap, Option, type Record, String } from 'effect';

/**
 * Source layers from lowest to highest.
 * A module may depend only on its own layer and the layers listed before it.
 */
const SOURCE_LAYERS = ['shared', 'features/connections', 'features/drafts', 'features/generations', 'features/results', 'app'] as const;

/**
 * Hexagonal role of a source module, derived from its path.
 */
export type SourceRole = 'application' | 'composition' | 'contract' | 'domain' | 'inbound' | 'kernel' | 'outbound' | 'presentation';

/**
 * What a module in one role may depend on.
 */
interface RoleRule {
  /**
   * Third-party packages the role may import; `*` allows any package.
   */
  readonly packages: readonly string[];
  /**
   * Source roles the role may import.
   */
  readonly roles: readonly SourceRole[];
}

/**
 * Where a source module sits in the architecture: its layer and its hexagonal role.
 */
interface SourceModule {
  /**
   * Index into {@link SOURCE_LAYERS}.
   */
  readonly layer: number;
  /**
   * Hexagonal role of the module.
   */
  readonly role: SourceRole;
}

/**
 * Dependency rules of the hexagonal architecture.
 * Domain and application code stay free of infrastructure; adapters depend inward only.
 */
const ROLE_RULES: Record.ReadonlyRecord<SourceRole, RoleRule> = {
  application: { packages: ['effect'], roles: ['application', 'domain', 'kernel'] },
  composition: { packages: ['*'], roles: ['application', 'composition', 'contract', 'domain', 'inbound', 'kernel', 'outbound', 'presentation'] },
  contract: { packages: ['effect'], roles: ['contract', 'domain', 'kernel'] },
  domain: { packages: ['effect'], roles: ['domain', 'kernel'] },
  inbound: { packages: ['effect', 'remix'], roles: ['application', 'contract', 'domain', 'inbound', 'kernel', 'presentation'] },
  kernel: { packages: ['effect'], roles: ['domain', 'kernel'] },
  outbound: { packages: ['@cloudflare/workers-types', 'effect', 'purejsimage'], roles: ['domain', 'kernel', 'outbound'] },
  presentation: { packages: ['effect', 'remix'], roles: ['contract', 'domain', 'kernel', 'presentation'] },
};

/**
 * Roles whose modules span the feature layers: the browser-to-server contract lives in `shared` so that every
 * slice's components can call it, yet describes its calls with the view schemas of every slice's domain.
 */
const LAYER_SPANNING_ROLES: readonly SourceRole[] = ['contract'];

/**
 * Modules of the app layer whose role is not implied by a folder name.
 */
const APP_MODULE_ROLES = HashMap.fromIterable<string, SourceRole>([
  ['src/app/application-layer.ts', 'composition'],
  ['src/app/assets.d.ts', 'composition'],
  ['src/app/layer-overrides.ts', 'composition'],
  ['src/app/platform-layer.ts', 'composition'],
  ['src/app/r2-storage.ts', 'composition'],
  ['src/app/request-boundary.ts', 'composition'],
  ['src/app/studio-layer.ts', 'composition'],
  ['src/app/studio-requirements.ts', 'application'],
  ['src/app/studio-service.ts', 'application'],
  ['src/app/user-data.ts', 'application'],
  ['src/app/worker-environment.ts', 'composition'],
  ['src/app/worker.ts', 'composition'],
]);

/**
 * Folder names that imply a role, checked in order.
 */
const FOLDER_ROLES: readonly (readonly [RegExp, SourceRole])[] = [
  [/^src\/app\/(?:http|mcp|rpc|views)\//u, 'inbound'],
  [/^src\/shared\/rpc\//u, 'contract'],
  [/^src\/shared\/routes\//u, 'presentation'],
  [/^src\/(?:.+\/)?ui\//u, 'presentation'],
  [/^src\/(?:.+\/)?model\//u, 'domain'],
  [/^src\/shared\/lib\//u, 'kernel'],
  [/^src\/(?:.+\/)?lib\//u, 'application'],
  [/^src\/(?:.+\/)?api\//u, 'outbound'],
];

/**
 * Derives the hexagonal role of a source path: explicit app modules first, then the first matching folder.
 * Returns none for paths that no rule covers, such as stylesheets or unknown folders.
 */
const roleOf = (path: string): Option.Option<SourceRole> => {
  return HashMap.get(APP_MODULE_ROLES, path).pipe(
    Option.orElse(() => {
      const match = Array.findFirst(FOLDER_ROLES, ([pattern]) => {
        return pattern.test(path);
      });

      return Option.map(match, ([, role]) => {
        return role;
      });
    }),
  );
};

/**
 * Classifies a project-relative source path, or returns none outside the architecture.
 */
export const classifySource = (path: string): Option.Option<SourceModule> => {
  const layer = Array.findFirstIndex(SOURCE_LAYERS, (name) => {
    return String.startsWith(`src/${name}/`)(path);
  });

  return Option.zipWith(layer, roleOf(path), (index, role) => {
    return { layer: index, role };
  });
};

/**
 * Package name of a bare import specifier (`remix/component` → `remix`).
 */
const packageOf = (specifier: string): string => {
  const segments = String.split(specifier, '/');

  if (String.startsWith('@')(specifier)) {
    return Array.join(Array.take(segments, 2), '/');
  }

  return Array.headNonEmpty(segments);
};

/**
 * Explains why an internal dependency breaks the layer order or role rules, or returns none when it is allowed.
 */
const internalViolation = (source: SourceModule, target: SourceModule, targetPath: string): Option.Option<string> => {
  if (target.layer > source.layer && !Array.contains(LAYER_SPANNING_ROLES, source.role)) {
    return Option.some(`${targetPath} belongs to a higher layer (${SOURCE_LAYERS[target.layer]}).`);
  }

  if (!Array.contains(ROLE_RULES[source.role].roles, target.role)) {
    return Option.some(`${source.role} code may not depend on ${target.role} code (${targetPath}).`);
  }

  return Option.none();
};

/**
 * Explains why a package import is not allowed for a role, or returns none when it is.
 */
const packageViolation = (source: SourceModule, specifier: string): Option.Option<string> => {
  const allowed = ROLE_RULES[source.role].packages;

  if (Array.contains(allowed, '*') || Array.contains(allowed, packageOf(specifier))) {
    return Option.none();
  }

  return Option.some(`${source.role} code may not import ${specifier}.`);
};

/**
 * Classifies the module an `@/` specifier resolves to, trying the path as written and with each source extension.
 */
const classifyAliasTarget = (targetPath: string): Option.Option<SourceModule> => {
  return Option.firstSomeOf([classifySource(targetPath), classifySource(`${targetPath}.ts`), classifySource(`${targetPath}.tsx`)]);
};

/**
 * Checks one import of a source module against the architecture and explains the violation, or returns none.
 * Relative imports and modules outside `src/` are not checked; `@/` imports must resolve to a classified module.
 */
export const dependencyViolation = (sourcePath: string, specifier: string): Option.Option<string> => {
  const source = classifySource(sourcePath);

  if (Option.isNone(source) || String.startsWith('.')(specifier)) {
    return Option.none();
  }

  if (!String.startsWith('@/')(specifier)) {
    return packageViolation(source.value, specifier);
  }

  const targetPath = `src/${String.slice(2)(specifier)}`;
  const target = classifyAliasTarget(targetPath);

  if (Option.isNone(target)) {
    return Option.some(`${specifier} is outside the source architecture.`);
  }

  return internalViolation(source.value, target.value, targetPath);
};
