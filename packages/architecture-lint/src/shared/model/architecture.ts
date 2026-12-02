import type { LookupTable } from '@microeinhundert/effect-kit';
import type { HashMap } from 'effect';

/**
 * What a module in one role may depend on.
 */
export interface RoleRule<Role extends string> {
  /**
   * Third-party packages the role may import; `*` allows any package.
   */
  readonly packages: readonly string[];
  /**
   * Roles of the project's own modules, and of the workspace modules in `packageRoles`, the role may import.
   */
  readonly roles: readonly Role[];
}

/**
 * What each role may depend on.
 */
export type RoleRules<Role extends string> = LookupTable<{ readonly [Name in Role]: RoleRule<Role> }>;

/**
 * The layered hexagonal architecture of one package: where its source modules sit and what each may import.
 * Paths are relative to the package root; a source module is any path inside a layer folder that a role covers.
 */
export interface Architecture<Role extends string> {
  /**
   * Layer folders relative to the package root (`src/shared`, or `src` for a package of one layer), from lowest to
   * highest. A module may import its own layer and the layers before it.
   */
  readonly layers: readonly string[];
  /**
   * Roles whose modules may import higher layers, such as a contract that describes its calls with the views of
   * every layer.
   */
  readonly layerSpanningRoles: readonly Role[];
  /**
   * Source paths whose role no folder implies, with their role; consulted before `pathRoles`.
   */
  readonly moduleRoles: HashMap.HashMap<string, Role>;
  /**
   * Module specifiers of workspace packages that have a role in this architecture, with that role, checked in order.
   * Such a module sits below every layer, so only the role rules apply to importing it.
   */
  readonly packageRoles: readonly (readonly [RegExp, Role])[];
  /**
   * Source path patterns that imply a role, checked in order.
   */
  readonly pathRoles: readonly (readonly [RegExp, Role])[];
  /**
   * What each role may depend on.
   */
  readonly roleRules: RoleRules<Role>;
}

/**
 * Where a source module sits in an architecture: its layer and its role.
 */
export interface SourceModule<Role extends string> {
  /**
   * Index into the architecture's layers.
   */
  readonly layer: number;
  /**
   * Role of the module.
   */
  readonly role: Role;
}
