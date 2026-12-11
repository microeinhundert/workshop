import type { Schema } from 'effect';

import type { FileTree } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * JSON fields by name, as a configuration or an entry holds them.
 */
type JsonFields = { readonly [Key in string]: Schema.Json };

/**
 * A case of a built-in constructor run by the bin: the repository's files, the configuration of one entry that uses the
 * constructor under the given id, and the Violations the bin reports, each as `<entry>: <subject>`.
 */
export interface BuiltInCase {
  /**
   * The configuration's description of the repository, its fields beside `checks`.
   */
  readonly config: JsonFields;
  readonly constructor: string;
  /**
   * The entry's fields beside its id and `use`, such as its options.
   */
  readonly entry?: JsonFields;
  readonly expected: readonly string[];
  readonly files: FileTree;
  readonly id: string;
}

/**
 * A layout other than the default one: shared workspaces in `tools/`, projects in `work/` with theirs in `libs/`.
 */
const WORK_LAYOUT = {
  projects: {
    folder: 'work',
    globs: ['libs/*'],
  },
  shared: ['tools/*'],
};

/**
 * A naming rule other than the default one: the `@corp/` scope, a project's package named `{project}.{name}`.
 */
const DOTTED_NAMING = {
  projectPackage: '{scope}{project}.{name}',
  scope: '@corp/',
};

/**
 * The root manifest of a repository whose workspaces sit in the given places.
 */
export const rootManifest = (workspaces: readonly string[]) => {
  return {
    name: 'root',
    type: 'module',
    workspaces,
  };
};

/**
 * A repository of the work layout: the shared `tools/kit`, a project `atlas` with a package `ui`, and whatever else the
 * case adds.
 */
const workRepository = (files: FileTree): FileTree => {
  return {
    'package.json': rootManifest(['tools/*', 'work/*/libs/*', 'packages/*']),
    'tools/kit/package.json': {
      name: '@corp/kit',
    },
    'work/atlas/libs/ui/package.json': {
      name: '@corp/atlas.ui',
    },
    ...files,
  };
};

/**
 * A case per built-in constructor that the configuration's description of the repository steers, in the order of the
 * constructors: a repository, the description and an entry that uses the constructor under an id of its own, and the
 * Violations the bin reports, as `<entry>: <subject>`. Each description departs from the defaults, so a constructor the
 * bin does not know, or one that ignores the description, reports other Violations; `nesting` reads no description,
 * so its entry's id is what its case configures.
 */
export const DESCRIBED_CASES: readonly BuiltInCase[] = [
  {
    config: {
      layout: {
        shared: ['tools/*'],
      },
    },
    constructor: 'location',
    expected: ['places: packages/kit'],
    files: {
      'package.json': rootManifest(['tools/*', 'packages/*']),
      'packages/kit/package.json': {
        name: '@corp/kit',
      },
      'tools/release/package.json': {
        name: '@corp/release',
      },
    },
    id: 'places',
  },
  {
    config: {},
    constructor: 'nesting',
    expected: ['nested: packages/kit/fixtures'],
    files: {
      'package.json': rootManifest(['packages/*', 'packages/kit/fixtures']),
      'packages/kit/fixtures/package.json': {
        name: '@corp/fixtures',
      },
      'packages/kit/package.json': {
        name: '@corp/kit',
      },
    },
    id: 'nested',
  },
  {
    config: {
      layout: WORK_LAYOUT,
      naming: DOTTED_NAMING,
    },
    constructor: 'name',
    expected: ['names: work/beacon/libs/core'],
    files: workRepository({
      'work/beacon/libs/core/package.json': {
        name: '@corp/beacon-core',
      },
    }),
    id: 'names',
  },
  {
    config: {
      layout: WORK_LAYOUT,
      naming: DOTTED_NAMING,
    },
    constructor: 'entry-module',
    expected: ['entries: tools/kit: . -> ./src/app/main.ts'],
    files: workRepository({
      'tools/kit/package.json': {
        exports: {
          '.': './src/app/main.ts',
        },
        name: '@corp/kit',
      },
      'work/atlas/libs/ui/package.json': {
        exports: {
          '.': './src/app/ui.ts',
        },
        name: '@corp/atlas.ui',
      },
    }),
    id: 'entries',
  },
  {
    config: {
      layout: WORK_LAYOUT,
      naming: DOTTED_NAMING,
    },
    constructor: 'dependency',
    expected: ['dependencies: tools/kit -> @corp/atlas.ui'],
    files: workRepository({
      'tools/kit/package.json': {
        dependencies: {
          '@corp/atlas.ui': '*',
        },
        name: '@corp/kit',
      },
      'work/atlas/libs/ui/package.json': {
        name: '@corp/atlas.ui',
        private: true,
      },
    }),
    id: 'dependencies',
  },
  {
    config: {
      layout: WORK_LAYOUT,
      names: {
        consumptionPoints: [
          {
            file: 'docs/consumers.md',
            projects: ['atlas'],
            reason: 'It lists the consumers.',
          },
        ],
      },
    },
    constructor: 'mention',
    expected: ['mentions: README.md names atlas'],
    files: workRepository({
      'docs/consumers.md': 'atlas consumes the kit.\n',
      'README.md': 'Atlas ships the maps.\n',
    }),
    id: 'mentions',
  },
  {
    config: {
      names: {
        retired: [
          {
            allowedIn: ['legacy'],
            name: 'gizmo',
          },
        ],
      },
    },
    constructor: 'retired-name',
    expected: ['retired: README.md holds gizmo'],
    files: {
      'legacy/notes.md': 'The gizmo lived here.\n',
      'README.md': 'The gizmo is gone.\n',
    },
    id: 'retired',
  },
  {
    config: {
      names: {
        repository: {
          name: 'foundry',
          places: [
            {
              file: 'README.md',
              reason: 'It introduces the repository.',
            },
          ],
        },
      },
    },
    constructor: 'repository-name',
    expected: ['repository: docs/guide.md'],
    files: {
      'docs/guide.md': 'Clone foundry first.\n',
      'README.md': 'The foundry repository.\n',
    },
    id: 'repository',
  },
  {
    config: {
      layout: WORK_LAYOUT,
      projectFiles: {
        required: ['OWNERS'],
      },
    },
    constructor: 'project-files',
    expected: ['project-files: work/beacon/OWNERS'],
    files: workRepository({
      'work/atlas/OWNERS': 'atlas-team\n',
      'work/beacon/libs/core/package.json': {
        name: '@corp/beacon.core',
      },
    }),
    id: 'project-files',
  },
];
