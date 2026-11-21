import { definePlugin } from 'vite-plus/lint/plugins';

import { hexagonalArchitecture } from './rules/hexagonal-architecture.ts';

/**
 * The Site's own lint rule: the hexagonal layering of `src/` that `tooling/architecture.ts` defines.
 */
export default definePlugin({
  meta: { name: 'site' },
  rules: {
    'hexagonal-architecture': hexagonalArchitecture,
  },
});
