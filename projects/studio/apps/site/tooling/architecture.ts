import type { Architecture, RoleRule } from '@microeinhundert/architecture-lint/architecture';
import { LookupTable } from '@microeinhundert/effect-kit';
import { HashMap, Tuple } from 'effect';

/**
 * Source layers from lowest to highest. A module may depend only on its own layer and the layers listed before it. The
 * page route table sits in `shared`, since features and views print page links from it: the query schemas it decodes
 * live in `shared/model` beside it for the same reason; the pages sit below the app, so a page imports features, shared
 * components and queries, and none of them imports a page.
 */
const SOURCE_LAYERS = Tuple.make('src/shared', 'src/features/connections', 'src/features/drafts', 'src/features/generations', 'src/features/results', 'src/features/snapshots', 'src/pages', 'src/app');

/**
 * Hexagonal role of a source module, derived from its path.
 */
export type SourceRole = 'application' | 'composition' | 'contract' | 'domain' | 'inbound' | 'kernel' | 'outbound' | 'presentation';

/**
 * Dependency rules of the hexagonal architecture.
 * Domain and application code stay free of infrastructure; adapters depend inward only.
 */
const ROLE_RULES = LookupTable.make<SourceRole, RoleRule<SourceRole>>({
  application: {
    packages: ['@microeinhundert/effect-kit', 'effect'],
    roles: ['application', 'domain', 'kernel'],
  },
  composition: {
    packages: ['*'],
    roles: ['application', 'composition', 'contract', 'domain', 'inbound', 'kernel', 'outbound', 'presentation'],
  },
  contract: {
    packages: ['@microeinhundert/effect-kit', 'effect'],
    roles: ['contract', 'domain', 'kernel'],
  },
  domain: {
    packages: ['@microeinhundert/effect-kit', 'effect'],
    roles: ['domain', 'kernel'],
  },
  inbound: {
    packages: ['@effect/ui', '@microeinhundert/effect-kit', 'effect'],
    roles: ['application', 'contract', 'domain', 'inbound', 'kernel', 'presentation'],
  },
  kernel: {
    packages: ['@microeinhundert/effect-kit', 'effect'],
    roles: ['domain', 'kernel'],
  },
  outbound: {
    packages: ['@cloudflare/workers-types', '@microeinhundert/effect-kit', 'effect', 'purejsimage'],
    roles: ['domain', 'kernel', 'outbound'],
  },
  presentation: {
    packages: ['@effect/ui', '@effect/ui-devtools', '@effect/ui-kit', '@microeinhundert/effect-kit', 'effect'],
    roles: ['contract', 'domain', 'kernel', 'presentation'],
  },
});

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
  ['src/app/studio-assets.d.ts', 'composition'],
  ['src/app/d1-database.ts', 'composition'],
  ['src/app/dev-clock.ts', 'composition'],
  ['src/app/platform-layer.ts', 'composition'],
  ['src/app/stored-user-data.ts', 'composition'],
  ['src/app/request-boundary.ts', 'composition'],
  ['src/app/request-database.ts', 'composition'],
  ['src/app/schema-gate.ts', 'composition'],
  ['src/app/studio-layer.ts', 'composition'],
  ['src/app/studio-site.ts', 'presentation'],
  ['src/app/worker-environment.ts', 'composition'],
  ['src/app/worker.ts', 'composition'],
]);

/**
 * Folder names that imply a role, checked in order.
 */
const FOLDER_ROLES: readonly (readonly [RegExp, SourceRole])[] = [
  [/^src\/app\/(?:http|mcp|rpc|views)\//u, 'inbound'],
  [/^src\/shared\/model\/rpc\//u, 'contract'],
  [/^src\/shared\/model\/routes\//u, 'presentation'],
  [/^src\/(?:shared|features\/[^/]+)\/client\//u, 'presentation'],
  [/^src\/pages\//u, 'presentation'],
  [/^src\/(?:.+\/)?ui\//u, 'presentation'],
  [/^src\/(?:.+\/)?model\//u, 'domain'],
  [/^src\/shared\/lib\//u, 'kernel'],
  [/^src\/(?:.+\/)?lib\//u, 'application'],
  [/^src\/(?:.+\/)?api\//u, 'outbound'],
];

/**
 * The workspace packages' entries and source modules with their role, below every layer of the Site, checked in order:
 * every module of `@microeinhundert/studio-ui` and `@microeinhundert/studio-icons` is presentation; of
 * `@microeinhundert/studio-image-search`, the provider adapters (`features/<provider>/api/`) are outbound, the `server`
 * entry (`app/studio-image-search-server.ts`), which composes them into the search the Worker alone runs, is
 * application, and the root entry (`app/studio-image-search.ts`) with the records and rules it exports
 * (`features/<provider>/model/`, `shared/`) is domain. The Site's imports name the entries; its architecture test names
 * every module by its path below the package's `src`.
 */
const PACKAGE_ROLES: readonly (readonly [RegExp, SourceRole])[] = [
  [/^@microeinhundert\/studio-ui(?:\/|$)/u, 'presentation'],
  [/^@microeinhundert\/studio-icons(?:\/|$)/u, 'presentation'],
  [/^@microeinhundert\/studio-image-search\/features\/[^/]+\/api\//u, 'outbound'],
  [/^@microeinhundert\/studio-image-search\/(?:server|app\/studio-image-search-server\.ts)$/u, 'application'],
  [/^@microeinhundert\/studio-image-search(?:$|\/(?:app\/studio-image-search\.ts$|features\/[^/]+\/model\/|shared\/))/u, 'domain'],
];

/**
 * The Site's architecture, which the Site's rule `site/hexagonal-architecture` (`tooling/lint/site-plugin.ts`) and the
 * dependency-graph checks of `tests/tooling/architecture.test.ts` enforce.
 */
export const SITE_ARCHITECTURE: Architecture<SourceRole> = {
  layers: SOURCE_LAYERS,
  layerSpanningRoles: LAYER_SPANNING_ROLES,
  moduleRoles: APP_MODULE_ROLES,
  packageRoles: PACKAGE_ROLES,
  pathRoles: FOLDER_ROLES,
  roleRules: ROLE_RULES,
};
