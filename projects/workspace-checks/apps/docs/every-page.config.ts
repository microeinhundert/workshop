import { everyPageConfig } from '@microeinhundert/docs/vite';
import { defineConfig } from 'vite-plus';

import { PROFILE } from '#src/shared/model/profile.ts';

/**
 * The configuration of `npm run test:every-page`: the suites that open every page of the built site in a browser alone.
 */
export default defineConfig(
  everyPageConfig({
    directory: import.meta.dirname,
    profile: PROFILE,
  }),
);
