import { LookupTable } from '@studio/effect-kit';
import { Array, HashMap, Option, pipe, String } from 'effect';

import type { Architecture, SourceModule } from '../model/architecture.ts';

/**
 * Subpath import prefix that maps to `src/` in a package's `package.json`.
 */
const SOURCE_IMPORT = '#src/';

/**
 * A module an import names: its path or specifier and its role.
 */
interface ImportTarget<Role extends string> {
  readonly path: string;
  readonly role: Role;
}

/**
 * The role of the first pattern that matches a path or specifier, or none.
 */
const matchingRole = <Role extends string>(patterns: readonly (readonly [RegExp, Role])[], subject: string): Option.Option<Role> => {
  const match = Array.findFirst(patterns, ([pattern]) => {
    return pattern.test(subject);
  });

  return Option.map(match, ([, role]) => {
    return role;
  });
};

/**
 * Derives the role of a source path: explicit modules first, then the first matching path pattern.
 * Returns none for paths that no rule covers, such as stylesheets or unknown folders.
 */
const roleOf = <Role extends string>(architecture: Architecture<Role>, path: string): Option.Option<Role> => {
  return HashMap.get(architecture.moduleRoles, path).pipe(
    Option.orElse(() => {
      return matchingRole(architecture.pathRoles, path);
    }),
  );
};

/**
 * Classifies a package-relative source path, or returns none outside the architecture.
 */
export const classifySource = <Role extends string>(architecture: Architecture<Role>, path: string): Option.Option<SourceModule<Role>> => {
  const layer = Array.findFirstIndex(architecture.layers, (name) => {
    return pipe(path, String.startsWith(`${name}/`));
  });

  return Option.zipWith(layer, roleOf(architecture, path), (index, role) => {
    return {
      layer: index,
      role,
    };
  });
};

/**
 * The role a workspace package module plays in the architecture, by its import specifier (`@studio/ui/shared/ui/button/button.ts`),
 * or none when the architecture gives the package no role.
 */
export const workspaceRole = <Role extends string>(architecture: Architecture<Role>, specifier: string): Option.Option<Role> => {
  return matchingRole(architecture.packageRoles, specifier);
};

/**
 * Package name of a bare import specifier (`effect/unstable/http` → `effect`, `@studio/ui/shared/ui/button/button.ts` → `@studio/ui`).
 */
const packageOf = (specifier: string): string => {
  const segments = String.split(specifier, '/');

  if (pipe(specifier, String.startsWith('@'))) {
    return Array.join(Array.take(segments, 2), '/');
  }

  return Array.headNonEmpty(segments);
};

/**
 * Explains why importing a module of the given role breaks the source module's role rule, or returns none.
 */
const roleViolation = <Role extends string>(architecture: Architecture<Role>, source: SourceModule<Role>, target: ImportTarget<Role>) => {
  if (Array.contains(LookupTable.get(architecture.roleRules, source.role).roles, target.role)) {
    return Option.none();
  }

  return Option.some(`${source.role} code may not depend on ${target.role} code (${target.path}).`);
};

/**
 * Explains why an internal dependency breaks the layer order or role rules, or returns none when it is allowed.
 */
const internalViolation = <Role extends string>(architecture: Architecture<Role>, source: SourceModule<Role>, target: ImportTarget<Role> & SourceModule<Role>) => {
  if (target.layer > source.layer && !Array.contains(architecture.layerSpanningRoles, source.role)) {
    return Option.some(`${target.path} belongs to a higher layer (${architecture.layers[target.layer]}).`);
  }

  return roleViolation(architecture, source, target);
};

/**
 * Explains why a package import is not allowed for a role, or returns none when it is. A workspace module with a role
 * in the architecture is checked against the role rules instead of the package list.
 */
const packageViolation = <Role extends string>(architecture: Architecture<Role>, source: SourceModule<Role>, specifier: string): Option.Option<string> => {
  const role = workspaceRole(architecture, specifier);

  if (Option.isSome(role)) {
    return roleViolation(architecture, source, {
      path: specifier,
      role: role.value,
    });
  }

  const allowed = LookupTable.get(architecture.roleRules, source.role).packages;

  if (Array.contains(allowed, '*') || Array.contains(allowed, packageOf(specifier))) {
    return Option.none();
  }

  return Option.some(`${source.role} code may not import ${specifier}.`);
};

/**
 * Checks one import of a source module against the architecture and explains the violation, or returns none.
 * Relative imports and modules outside `src/` are not checked; `#src/` imports must name a classified module,
 * extension included.
 */
export const dependencyViolation = <Role extends string>(architecture: Architecture<Role>, sourcePath: string, specifier: string): Option.Option<string> => {
  const source = classifySource(architecture, sourcePath);

  if (Option.isNone(source) || pipe(specifier, String.startsWith('.'))) {
    return Option.none();
  }

  if (!pipe(specifier, String.startsWith(SOURCE_IMPORT))) {
    return packageViolation(architecture, source.value, specifier);
  }

  const targetPath = `src/${pipe(specifier, String.slice(SOURCE_IMPORT.length))}`;
  const target = classifySource(architecture, targetPath);

  if (Option.isNone(target)) {
    return Option.some(`${specifier} is outside the source architecture.`);
  }

  return internalViolation(architecture, source.value, {
    ...target.value,
    path: targetPath,
  });
};
