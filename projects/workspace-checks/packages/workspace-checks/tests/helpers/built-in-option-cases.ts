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
  {
    config: {},
    constructor: 'unused-exports',
    entry: {
      options: {
        roots: ['packages/app/src/cli.ts'],
        testFolders: ['specs'],
      },
    },
    expected: ['exports: packages/app/src/helper.ts: test-only export forSpecs', 'exports: packages/app/src/helper.ts: unused export forNobody'],
    files: {
      'package.json': rootManifest(['packages/*']),
      'packages/app/package.json': {
        exports: {
          '.': './src/index.ts',
        },
        name: '@corp/app',
      },
      'packages/app/specs/helper.ts': "import { forSpecs } from '../src/helper.ts';\n\nexport const own = forSpecs;\n",
      'packages/app/src/cli.ts': 'export const run = 1;\n',
      'packages/app/src/helper.ts': 'export const forSpecs = 1;\nexport const forNobody = 2;\n',
      'packages/app/src/index.ts': 'export const published = 1;\n',
    },
    id: 'exports',
  },
];
