/**
 * Source layers from lowest to highest.
 * A module may depend only on its own layer and the layers listed before it.
 */
export const SOURCE_LAYERS = ['shared', 'features/connections', 'features/drafts', 'features/generations', 'features/results', 'app'] as const;

/**
 * Hexagonal role of a source module, derived from its path.
 */
export type SourceRole = 'application' | 'composition' | 'domain' | 'inbound' | 'kernel' | 'outbound' | 'presentation';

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
export interface SourceModule {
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
export const ROLE_RULES: Readonly<Record<SourceRole, RoleRule>> = {
  application: { packages: ['effect'], roles: ['application', 'domain', 'kernel'] },
  composition: { packages: ['*'], roles: ['application', 'composition', 'domain', 'inbound', 'kernel', 'outbound', 'presentation'] },
  domain: { packages: ['effect'], roles: ['domain', 'kernel'] },
  inbound: { packages: ['effect', 'remix'], roles: ['application', 'domain', 'inbound', 'kernel', 'presentation'] },
  kernel: { packages: ['effect'], roles: ['domain', 'kernel'] },
  outbound: { packages: ['@cloudflare/workers-types', 'effect', 'purejsimage'], roles: ['domain', 'kernel', 'outbound'] },
  presentation: { packages: ['effect', 'remix'], roles: ['domain', 'kernel', 'presentation'] },
};

/**
 * Modules of the app layer whose role is not implied by a folder name.
 */
const APP_MODULE_ROLES: Readonly<Record<string, SourceRole>> = {
  'src/app/assets.d.ts': 'composition',
  'src/app/r2-storage.ts': 'composition',
  'src/app/studio-layer.ts': 'composition',
  'src/app/studio-service.ts': 'application',
  'src/app/transport-data.ts': 'inbound',
  'src/app/worker.ts': 'composition',
};

/**
 * Folder names that imply a role, checked in order.
 */
const FOLDER_ROLES: readonly (readonly [RegExp, SourceRole])[] = [
  [/^src\/app\/(?:http|mcp)\//u, 'inbound'],
  [/^src\/(?:.+\/)?ui\//u, 'presentation'],
  [/^src\/(?:.+\/)?model\//u, 'domain'],
  [/^src\/shared\/lib\//u, 'kernel'],
  [/^src\/(?:.+\/)?lib\//u, 'application'],
  [/^src\/(?:.+\/)?api\//u, 'outbound'],
];

/**
 * Derives the hexagonal role of a source path: explicit app modules first, then the first matching folder.
 * Returns null for paths that no rule covers, such as stylesheets or unknown folders.
 */
const roleOf = (path: string): null | SourceRole => {
  const explicit = APP_MODULE_ROLES[path];

  if (explicit !== undefined) {
    return explicit;
  }

  const match = FOLDER_ROLES.find(([pattern]) => {
    return pattern.test(path);
  });

  return match?.[1] ?? null;
};

/**
 * Classifies a project-relative source path, or returns null outside the architecture.
 */
export const classifySource = (path: string): null | SourceModule => {
  const layer = SOURCE_LAYERS.findIndex((name) => {
    return path.startsWith(`src/${name}/`);
  });

  const role = roleOf(path);

  if (layer === -1 || role === null) {
    return null;
  }

  return { layer, role };
};

/**
 * Package name of a bare import specifier (`remix/component` → `remix`).
 */
export const packageOf = (specifier: string): string => {
  const segments = specifier.split('/');

  if (specifier.startsWith('@')) {
    return segments.slice(0, 2).join('/');
  }

  return segments[0] ?? specifier;
};

/**
 * Explains why an internal dependency breaks the layer order or role rules, or returns null when it is allowed.
 */
const internalViolation = (source: SourceModule, target: SourceModule, targetPath: string): null | string => {
  if (target.layer > source.layer) {
    return `${targetPath} belongs to a higher layer (${SOURCE_LAYERS[target.layer]}).`;
  }

  if (!ROLE_RULES[source.role].roles.includes(target.role)) {
    return `${source.role} code may not depend on ${target.role} code (${targetPath}).`;
  }

  return null;
};

/**
 * Explains why a package import is not allowed for a role, or returns null when it is.
 */
const packageViolation = (source: SourceModule, specifier: string): null | string => {
  const allowed = ROLE_RULES[source.role].packages;

  if (allowed.includes('*') || allowed.includes(packageOf(specifier))) {
    return null;
  }

  return `${source.role} code may not import ${specifier}.`;
};

/**
 * Checks one import of a source module against the architecture and explains the violation, or returns null.
 * Relative imports and modules outside `src/` are not checked; `@/` imports must resolve to a classified module.
 */
export const dependencyViolation = (sourcePath: string, specifier: string): null | string => {
  const source = classifySource(sourcePath);

  if (source === null || specifier.startsWith('.')) {
    return null;
  }

  if (!specifier.startsWith('@/')) {
    return packageViolation(source, specifier);
  }

  const targetPath = `src/${specifier.slice(2)}`;
  const target = classifySource(targetPath) ?? classifySource(`${targetPath}.ts`) ?? classifySource(`${targetPath}.tsx`);

  if (target === null) {
    return `${specifier} is outside the source architecture.`;
  }

  return internalViolation(source, target, targetPath);
};
