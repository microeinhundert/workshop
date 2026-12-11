import { type BuiltInCase, rootManifest } from '#tests/helpers/built-in-cases.ts';

/**
 * A case per built-in constructor that its entry's options steer, in the order of the constructors, as
 * `DESCRIBED_CASES` gives them: each entry's options depart from the defaults, with paths relative to the repository
 * root, where the configuration sits.
 */
export const OPTION_CASES: readonly BuiltInCase[] = [
  {
    config: {},
    constructor: 'broken-link',
    entry: {
      options: {
        skip: ['vendor'],
      },
    },
    expected: ['links: README.md links missing.md'],
    files: {
      'README.md': 'See [the guide](missing.md).\n',
      'vendor/README.md': 'See [the notes](notes.md).\n',
    },
    id: 'links',
  },
  {
    config: {},
    constructor: 'mcp-parity',
    entry: {
      options: {
        claude: 'agents/claude.json',
        codex: 'agents/codex.toml',
      },
    },
    expected: ['mcp: docs'],
    files: {
      'agents/claude.json': {
        mcpServers: {
          docs: {
            type: 'http',
            url: 'https://docs.example/mcp',
          },
        },
      },
      'agents/codex.toml': '',
    },
    id: 'mcp',
  },
  {
    config: {},
    constructor: 'vite-plus-pins',
    entry: {
      options: {
        vitePlus: 'tooling/vite-plus.json',
      },
    },
    expected: ['pins: packages/app/package.json: devDependencies["@vitest/coverage-v8"]'],
    files: {
      'package.json': {
        ...rootManifest(['packages/*']),
        overrides: {
          vite: 'npm:vite@8.0.0',
          vitest: '5.0.0',
        },
      },
      'packages/app/package.json': {
        devDependencies: {
          '@vitest/coverage-v8': '4.0.0',
        },
        name: '@corp/app',
      },
      'tooling/vite-plus.json': {
        dependencies: {
          vite: 'npm:vite@8.0.0',
          vitest: '5.0.0',
        },
        name: 'vite-plus',
      },
    },
    id: 'pins',
  },
];
