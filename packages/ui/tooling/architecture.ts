import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module of the UI kit: every module is presentation.
 */
type UiRole = 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: three presentation layers, lowest
 * first. `src/styles` holds the design tokens, base styles, breakpoints and class-name joining; `src/binding` binds
 * Effect to the Remix component lifecycle; `src/components` holds the generic components, which may use both. Every
 * layer imports Effect and Remix and nothing else, so no application, and no package of one, reaches into the kit.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/styles', 'src/binding', 'src/components'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [[/^src\//u, 'presentation']],
  roleRules: {
    presentation: {
      packages: ['effect', 'remix'],
      roles: ['presentation'],
    },
  },
};
