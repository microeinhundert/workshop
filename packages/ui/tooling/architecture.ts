import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module of the UI kit: every module is presentation.
 */
type UiRole = 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: three presentation layers, lowest
 * first. `src/lib` holds the TypeScript helpers the primitives and the Site share: class-name joining, mutation
 * progress, event streams and the pointer and zoom arithmetic of gestures; `src/styles` holds only stylesheets (design
 * tokens, base styles, breakpoints); `src/primitives` holds the Effect UI primitives, one directory per primitive with
 * its stylesheet. Every layer imports Effect, Effect UI (`@effect/ui`, `@effect/ui-kit`) and the Studio's icons and
 * nothing else, so no application, and no package of one, reaches into the kit.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/lib', 'src/styles', 'src/primitives'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [[/^src\//u, 'presentation']],
  roleRules: {
    presentation: {
      packages: ['effect', '@effect/ui', '@effect/ui-kit', '@studio/icons'],
      roles: ['presentation'],
    },
  },
};
