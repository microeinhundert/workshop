import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a source module of the package, derived from its folder.
 */
type SharedRole = 'domain' | 'kernel' | 'presentation';

/**
 * The package's architecture, which its rule `shared/hexagonal-architecture` enforces: the domain (`model/`) below the
 * kernel (`lib/`), and the route map (`routes/`) on its own.
 */
export const SHARED_ARCHITECTURE: Architecture<SharedRole> = {
  layers: ['src/model', 'src/lib', 'src/routes'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [
    [/^src\/model\//u, 'domain'],
    [/^src\/lib\//u, 'kernel'],
    [/^src\/routes\//u, 'presentation'],
  ],
  roleRules: {
    domain: { packages: ['effect'], roles: ['domain', 'kernel'] },
    kernel: { packages: ['effect'], roles: ['domain', 'kernel'] },
    presentation: { packages: ['remix'], roles: ['presentation'] },
  },
};
