import { architecturePlugin } from '@microeinhundert/architecture-lint/plugin';

import { RELEASE_KIT_ARCHITECTURE } from '../architecture.ts';

/**
 * release-kit's own lint rule, `release-kit/hexagonal-architecture`: the hexagonal layering of `src/` that
 * `tooling/architecture.ts` defines, enforced by the rule of `@microeinhundert/architecture-lint`.
 */
export default architecturePlugin('release-kit', RELEASE_KIT_ARCHITECTURE);
