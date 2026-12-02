import { architecturePlugin } from '@microeinhundert/architecture-lint/plugin';

import { UI_ARCHITECTURE } from '../architecture.ts';

/**
 * The UI kit's own lint rule, `ui/hexagonal-architecture`: the dependencies of `src/` that `tooling/architecture.ts`
 * allows, enforced by the rule of `@microeinhundert/architecture-lint`.
 */
export default architecturePlugin('ui', UI_ARCHITECTURE);
