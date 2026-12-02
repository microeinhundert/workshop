import type { Architecture, RoleRule } from '@microeinhundert/architecture-lint/architecture';
import { LookupTable } from '@microeinhundert/effect-kit';
import { HashMap } from 'effect';

/**
 * Hexagonal role of a module of the UI kit: every module is presentation.
 */
type UiRole = 'presentation';

/**
 * The UI kit's architecture, which its rule `ui/hexagonal-architecture` enforces: one presentation layer, `src/shared`,
 * of three segments. `shared/model` holds the pure helpers the primitives and the Site share (class-name joining,
 * mutation progress and the pointer and zoom arithmetic of gestures), `shared/lib` the event streams and the gesture
 * tracking that reads the DOM, and `shared/ui`
 * the Effect UI primitives, one directory per primitive with its stylesheet, and the design styles (`styles/`: tokens,
 * base styles, breakpoints). Every module imports Effect, Effect UI (`@effect/ui`, `@effect/ui-kit`) and the Studio's
 * icons and nothing else, so no application, and no package of one, reaches into the kit.
 */
export const UI_ARCHITECTURE: Architecture<UiRole> = {
  layers: ['src/shared'],
  layerSpanningRoles: [],
  moduleRoles: HashMap.empty(),
  packageRoles: [],
  pathRoles: [[/^src\//u, 'presentation']],
  roleRules: LookupTable.make<UiRole, RoleRule<UiRole>>({
    presentation: {
      packages: ['effect', '@effect/ui', '@effect/ui-kit', '@microeinhundert/effect-kit', '@microeinhundert/studio-icons'],
      roles: ['presentation'],
    },
  }),
};
