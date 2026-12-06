import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  lint: HOUSE_PRESET,
});
