import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a source module of the package, derived from its folder.
 */
type SharedRole = 'domain' | 'kernel' | 'outbound' | 'presentation';

/**
 * The package's architecture, which its rule `shared/hexagonal-architecture` enforces: the domain (`model/`) below the
 * kernel (`lib/`) below the outbound adapters (`api/`), and the route map (`routes/`) on its own. The test support in
 * `testing/` is outside the architecture.
 */
export const SHARED_ARCHITECTURE: Architecture<SharedRole> = {
  layers: ['src/model', 'src/lib', 'src/api', 'src/routes'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [
    [/^src\/model\//u, 'domain'],
    [/^src\/lib\//u, 'kernel'],
    [/^src\/api\//u, 'outbound'],
    [/^src\/routes\//u, 'presentation'],
  ],
  roleRules: {
    domain: { packages: ['effect'], roles: ['domain', 'kernel'] },
    kernel: { packages: ['effect'], roles: ['domain', 'kernel'] },
    outbound: { packages: ['effect'], roles: ['domain', 'kernel', 'outbound'] },
    presentation: { packages: ['remix'], roles: ['presentation'] },
  },
};
