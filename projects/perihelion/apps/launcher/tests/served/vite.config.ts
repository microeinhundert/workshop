import { defineConfig } from 'vite-plus';

import { launcherBuild } from '#src/app/vite/launcher-build.ts';

export default defineConfig(launcherBuild(`${import.meta.dirname}/main.ts`));
