import { storiesProject } from '@microeinhundert/storybook/vite';
import { defineConfig } from 'vite-plus';

export default defineConfig({
  test: {
    projects: [storiesProject(import.meta.dirname)],
  },
});
