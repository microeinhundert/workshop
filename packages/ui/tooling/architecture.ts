import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module of the UI kit: every module is presentation.
 */
type UiRole = 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: four presentation layers, lowest
 * first. `src/lib` holds the TypeScript helpers components share (class-name joining); `src/styles` holds only
 * stylesheets (design tokens, base styles, breakpoints); `src/binding` binds Effect to the Remix component lifecycle;
 * `src/components` holds the generic components, one directory per component with its stylesheet, which may use all three. Every
 * layer imports Effect and Remix and nothing else, so no application, and no package of one, reaches into the kit.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/lib', 'src/styles', 'src/binding', 'src/components'],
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
