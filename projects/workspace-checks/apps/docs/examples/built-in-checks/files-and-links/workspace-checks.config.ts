import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    { id: 'project-files', use: 'project-files' },
    {
      id: 'broken-link',
      options: {
        extensions: ['.md', '.mdx'],
        repositoryUrls: ['https://github.com/acme/shop/blob/main'],
        skip: ['CHANGELOG.md'],
      },
      use: 'broken-link',
    },
  ],
  projectFiles: {
    glossary: {
      file: 'GLOSSARY.md',
      map: 'GLOSSARY-MAP.md',
    },
    required: ['README.md'],
  },
});
