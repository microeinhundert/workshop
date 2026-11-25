import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: STUDIO_LINT,
});
