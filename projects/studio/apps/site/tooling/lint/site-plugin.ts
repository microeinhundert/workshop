import { architecturePlugin } from '@microeinhundert/architecture-lint/plugin';

import { SITE_ARCHITECTURE } from '../architecture.ts';

/**
 * The Site's own lint rule, `site/hexagonal-architecture`: the hexagonal layering of `src/` that
 * `tooling/architecture.ts` defines, enforced by the rule of `@microeinhundert/architecture-lint`.
 */
export default architecturePlugin('site', SITE_ARCHITECTURE);
