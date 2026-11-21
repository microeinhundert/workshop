import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module the UI kit imports: its own modules are presentation; `@studio/shared` lends it domain
 * values, kernel helpers and the route map.
 */
type UiRole = 'domain' | 'kernel' | 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: three presentation layers, lowest
 * first. `src/styles` holds the design tokens, base styles, breakpoints and class-name joining; `src/binding` binds
 * Effect to the Remix component lifecycle; `src/components` holds the shared components, which may use both. Every
 * layer imports Effect, Remix and the domain, kernel and routes of `@studio/shared`, never its server-only adapters.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/styles', 'src/binding', 'src/components'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [
    [/^@studio\/shared\/model\//u, 'domain'],
    [/^@studio\/shared\/lib\//u, 'kernel'],
    [/^@studio\/shared\/routes\//u, 'presentation'],
  ],
  pathRoles: [[/^src\//u, 'presentation']],
  roleRules: {
    domain: { packages: ['effect'], roles: ['domain', 'kernel'] },
    kernel: { packages: ['effect'], roles: ['domain', 'kernel'] },
    presentation: { packages: ['effect', 'remix'], roles: ['domain', 'kernel', 'presentation'] },
  },
};
