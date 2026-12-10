import { LookupTable } from '@microeinhundert/effect-kit';
import { HashMap } from 'effect';

import type { Architecture, RoleRule } from '#src/shared/model/architecture.ts';

/**
 * Roles of the test architecture.
 */
export type LayeredRole = 'application' | 'composition' | 'contract' | 'domain' | 'outbound' | 'presentation';

/**
 * A small layered architecture in the Site's mold: `shared` below `features` below `app`, roles derived from folder
 * names, one composition root, a layer-spanning contract and the domain modules of a workspace package
 * `@microeinhundert/kernel`.
 */
export const LAYERED_ARCHITECTURE: Architecture<LayeredRole> = {
  layers: ['src/shared', 'src/features', 'src/app'],
  layerSpanningRoles: ['contract'],
  moduleRoles: HashMap.fromIterable<string, LayeredRole>([['src/app/main.ts', 'composition']]),
  packageRoles: [[/^@microeinhundert\/kernel\/model\//u, 'domain']],
  pathRoles: [
    [/^src\/shared\/rpc\//u, 'contract'],
    [/^src\/(?:.+\/)?ui\//u, 'presentation'],
    [/^src\/(?:.+\/)?model\//u, 'domain'],
    [/^src\/(?:.+\/)?lib\//u, 'application'],
    [/^src\/(?:.+\/)?api\//u, 'outbound'],
  ],
  roleRules: LookupTable.make<LayeredRole, RoleRule<LayeredRole>>({
    application: {
      packages: ['effect'],
      roles: ['application', 'domain'],
    },
    composition: {
      packages: ['*'],
      roles: ['application', 'composition', 'contract', 'domain', 'outbound', 'presentation'],
    },
    contract: {
      packages: ['effect'],
      roles: ['contract', 'domain'],
    },
    domain: {
      packages: ['effect'],
      roles: ['domain'],
    },
    outbound: {
      packages: ['effect'],
      roles: ['domain', 'outbound'],
    },
    presentation: {
      packages: ['@effect/ui', 'effect'],
      roles: ['contract', 'domain', 'presentation'],
    },
  }),
};
