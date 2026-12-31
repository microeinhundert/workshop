import { packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { STORIES_EXEMPTIONS, storiesProject } from '@microeinhundert/storybook/vite';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  packageConfig({
    exemptions: [
      ...STORIES_EXEMPTIONS,
      {
        // A part brings its own styles, which have nothing to name: whoever renders it has them.
        files: ['src/shared/ui/*.tsx', 'src/features/*/ui/*.tsx'],
        rules: {
          'import/no-unassigned-import': [
            'error',
            {
              allow: ['#src/**/*.css'],
            },
          ],
        },
      },
      {
        // How high a block is, only the browser knows.
        files: ['src/features/map/ui/use-map-layout.ts'],
        rules: {
          'house/no-direct-dom': 'off',
        },
      },
    ],
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: 'package',
          },
        },
        storiesProject(import.meta.dirname),
      ],
    },
  }),
);
