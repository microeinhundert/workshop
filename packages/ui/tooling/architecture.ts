import type { Architecture } from '@studio/architecture-lint/architecture';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module of the UI kit: every module is presentation.
 */
type UiRole = 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: three presentation layers, lowest
 * first. `src/lib` holds the TypeScript helpers components share: class-name joining and the binding of Effect to the
 * Remix component lifecycle and the motion built on Remix's animation helpers; `src/styles` holds only stylesheets (design tokens, base styles, breakpoints);
 * `src/components` holds the generic components, one directory per component with its stylesheet, which may use both. Every
 * layer imports Effect and Remix (with Remix's `@remix-run/ui` kit) and nothing else, so no application, and no package of one, reaches into the kit.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/lib', 'src/styles', 'src/components'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [[/^src\//u, 'presentation']],
  roleRules: {
    presentation: {
      packages: ['effect', 'remix', '@remix-run/ui'],
      roles: ['presentation'],
    },
  },
};
