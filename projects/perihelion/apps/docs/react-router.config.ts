import { docsRouterConfig } from '@microeinhundert/docs/vite';

import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * A static sub-site, as the docs shell builds one: its configuration with this project's folder and profile.
 */
export default docsRouterConfig({
  directory: import.meta.dirname,
  profile: PROFILE,
});
