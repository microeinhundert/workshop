import { architecturePlugin } from '@studio/architecture-lint/plugin';

import { SHARED_ARCHITECTURE } from '../architecture.ts';

/**
 * The package's own lint rule, `shared/hexagonal-architecture`: the layering of `src/` that `tooling/architecture.ts`
 * defines, enforced by the rule of `@studio/architecture-lint`.
 */
export default architecturePlugin('shared', SHARED_ARCHITECTURE);
