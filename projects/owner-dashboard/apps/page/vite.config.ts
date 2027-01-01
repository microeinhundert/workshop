import { HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { STORIES_EXEMPTIONS, storiesProject } from '@microeinhundert/storybook/vite';
import { Struct } from 'effect';
import { defineConfig } from 'vite-plus';

import { previewPicturePlugin } from '#src/app/vite/preview-picture-plugin.ts';

/**
 * The checks of the package.
 */
const CHECKS = packageConfig({
  exemptions: [
    ...STORIES_EXEMPTIONS,
    {
      // A part brings its own styles, which have nothing to name: whoever renders it has them, on the page and alone.
      files: ['src/app/ui/*.tsx', 'src/shared/ui/*.tsx', 'src/features/*/ui/*.tsx'],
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
      // Where the page starts: it brings the stylesheet and the root of React, and no fiber runs before its own.
      files: ['src/app/main.tsx'],
      rules: {
        'house/no-detached-effect-run': 'off',
        'house/no-direct-dom': 'off',
        'import/no-unassigned-import': [
          'error',
          {
            allow: ['#src/**/*.css'],
          },
        ],
      },
    },
    {
      // The frame of the page sets its theme on the root of the document, and so does the story that stands for it.
      files: ['.storybook/dark.ts'],
      rules: {
        'house/no-direct-dom': 'off',
        'house/no-mutation': 'off',
      },
    },
    {
      // Vite calls the plugin's hook outside any application runtime and awaits its promise.
      files: ['src/app/vite/preview-picture-plugin.ts'],
      rules: {
        'house/no-detached-effect-run': 'off',
      },
    },
    {
      // The clipboard, the focus and the place of an element are the browser's own.
      files: ['src/shared/ui/use-copy.ts', 'src/shared/ui/use-kept-focus.ts'],
      rules: {
        'house/no-direct-dom': 'off',
      },
    },
    {
      // A story has no fiber above it either, and its store is made at once.
      files: ['.storybook/example-page.tsx'],
      rules: {
        'house/no-detached-effect-run': 'off',
      },
    },
    {
      // A hook has no fiber above it. React ends what follows the documents and the
      // time, and what became of a press; a change runs on, or it would be lost.
      files: ['src/app/use-dashboard.ts', 'src/app/use-moment.ts', 'src/app/use-owner-changes.ts', 'src/shared/ui/use-copy.ts'],
      rules: {
        'house/no-detached-effect-run': 'off',
      },
    },
    {
      // The database calls back outside of any fiber, one change after another, and waits for no answer.
      files: ['src/shared/api/claude-document-store.ts', 'tests/helpers/claude-database.ts'],
      rules: {
        'house/no-unsafe-effect-apis': [
          'error',
          {
            allow: ['Queue.failCauseUnsafe', 'Queue.offerUnsafe'],
          },
        ],
      },
    },
  ],
  test: {
    coverage: {
      ...HOUSE_COVERAGE,
      exclude: [
        // Brings the page to life, which only a browser does with the runtime of the page.
        'src/app/main.tsx',
      ],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'page',
        },
      },
      storiesProject(import.meta.dirname),
    ],
  },
});

export default defineConfig(
  Struct.assign(CHECKS, {
    // The page is served from a folder whose address nobody knows before the upload.
    base: './',
    plugins: [previewPicturePlugin()],
  }),
);
