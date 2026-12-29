import type { Architecture, RoleRule } from '@microeinhundert/architecture-lint/architecture';
import { LookupTable } from '@microeinhundert/effect-kit';
import { HashMap, Tuple } from 'effect';

import { BUNDLED_PACKAGES } from './bundled-packages.ts';

/**
 * Source layers from lowest to highest: what no single slice owns, the slices (configuration, the
 * workspace graph, the planner, later observing, steps and target kinds), and the composition
 * root with the command line. A module may depend only on its own layer and the layers before it,
 * so slices may use each other and `shared`, and nothing below `app` reaches the command line.
 */
const SOURCE_LAYERS = Tuple.make('src/shared', 'src/features', 'src/app');

/**
 * Hexagonal role of a source module, derived from its segment: `model/` is the domain (Schemas, pure planning),
 * `lib/` the application (use cases over the platform services), `api/` the outbound adapters (the platform services
 * and their live layers, file and process access) and `app/` the composition.
 */
type SourceRole = 'application' | 'composition' | 'domain' | 'outbound';

/**
 * What each role may import: the domain stays pure, the application reaches platforms only through the
 * services of `api/`, and only an adapter or the composition imports Node's platform layer or a third-party
 * package. The domain and the application import effect-kit for its pure helpers (`LookupTable`, which
 * `house/prefer-lookup-table` asks for); its process runner stays with the adapters, which the services of
 * `api/` wrap. They import the types of `@microeinhundert/workspaces` (`Workspace`, `PackageManifest`);
 * reading the repository (`repositoryAt`) is the adapter's, in `src/features/workspaces/api/`.
 */
const ROLE_RULES = LookupTable.make<SourceRole, RoleRule<SourceRole>>({
  application: {
    packages: [...BUNDLED_PACKAGES, 'effect'],
    roles: ['application', 'domain', 'outbound'],
  },
  composition: {
    packages: ['*'],
    roles: ['application', 'composition', 'domain', 'outbound'],
  },
  domain: {
    packages: [...BUNDLED_PACKAGES, 'effect'],
    roles: ['domain'],
  },
  outbound: {
    // Changesets and the workspace reader it plans over are imported by the Changesets adapter alone
    // (`src/shared/api/changesets.ts`); effect-kit runs processes. Node's hashes are imported by the content digest
    // alone (`src/shared/api/content-digest.ts`), which digests a file as it is read.
    packages: ['@changesets/apply-release-plan', '@changesets/assemble-release-plan', '@changesets/config', '@changesets/read', '@changesets/types', '@manypkg/get-packages', ...BUNDLED_PACKAGES, 'effect', 'node:crypto'],
    roles: ['domain', 'outbound'],
  },
});

/**
 * Folder names that imply a role, checked in order.
 */
const FOLDER_ROLES: readonly (readonly [RegExp, SourceRole])[] = [
  [/^src\/app\//u, 'composition'],
  [/^src\/(?:.+\/)?model\//u, 'domain'],
  [/^src\/(?:.+\/)?lib\//u, 'application'],
  [/^src\/(?:.+\/)?api\//u, 'outbound'],
];

/**
 * release-kit's architecture, which its rule `release-kit/hexagonal-architecture`
 * (`tooling/lint/release-kit-plugin.ts`) enforces.
 */
export const RELEASE_KIT_ARCHITECTURE: Architecture<SourceRole> = {
  layers: SOURCE_LAYERS,
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: FOLDER_ROLES,
  roleRules: ROLE_RULES,
};
