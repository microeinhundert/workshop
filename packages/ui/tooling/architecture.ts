import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module of the UI kit: every module is presentation.
 */
type UiRole = 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: four presentation layers, lowest
 * first. `src/lib` holds the TypeScript helpers the Remix components share: class-name joining, the binding of Effect to
 * the Remix component lifecycle and the motion built on Remix's animation helpers; `src/styles` holds only stylesheets
 * (design tokens, base styles, breakpoints); `src/primitives` holds the Effect UI primitives, one directory per primitive
 * with its stylesheet; `src/components` holds the Remix components, which style themselves with
 * the primitives' stylesheets. Every layer imports Effect, Remix (with Remix's `@remix-run/ui` kit), Effect UI
 * (`@effect/ui`, `@effect/ui-kit`) and the Studio's icons and nothing else, so no application, and no package of one,
 * reaches into the kit.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/lib', 'src/styles', 'src/primitives', 'src/components'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [[/^src\//u, 'presentation']],
  roleRules: {
    presentation: {
      packages: ['effect', 'remix', '@remix-run/ui', '@effect/ui', '@effect/ui-kit', '@studio/icons'],
      roles: ['presentation'],
    },
  },
};
