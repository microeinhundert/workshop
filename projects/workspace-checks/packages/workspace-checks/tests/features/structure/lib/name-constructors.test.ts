import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { builtInRun, foundSubjects, plainViolations, PROJECTS_DESCRIPTION } from '#tests/helpers/built-in-runs.ts';

/**
 * The entries of the three name checks.
 */
const NAME_ENTRIES = [
  {
    id: 'mention',
    use: 'mention',
  },
  {
    id: 'retired-name',
    use: 'retired-name',
  },
  {
    id: 'repository-name',
    use: 'repository-name',
  },
];

/**
 * The name lists of a repository called `forge` with the project `atlas`: a workflow and a folder of changesets that
 * consume it, the files that may name the repository, and a retired name allowed in the project's folder.
 */
const NAMES = {
  consumptionPoints: [
    {
      file: '.github/workflows/atlas.yml',
      projects: ['atlas'],
      reason: "The project's own workflow.",
    },
    {
      file: '.changeset/',
      projects: ['atlas'],
      reason: 'The pending changesets name the packages they bump.',
    },
  ],
  repository: {
    name: 'forge',
    places: [
      {
        file: 'package.json',
        reason: 'The root manifest names the repository.',
      },
    ],
  },
  retired: [
    {
      allowedIn: ['projects/atlas/'],
      name: 'old-lint',
    },
  ],
};

/**
 * A repository of the project `atlas` whose files name it, the repository and a retired name in and out of their
 * places.
 */
const NAMED_REPOSITORY = {
  '.changeset/brave-fox.md': '---\n"@acme/atlas-ui": patch\n---\n',
  '.github/workflows/atlas.yml': 'name: atlas\n',
  'docs/guide.md': 'Run ATLAS_LINT before old-lint in forge.\n',
  'package.json': {
    name: 'forge',
    workspaces: ['projects/*/packages/*'],
  },
  'projects/atlas/README.md': '# atlas\n\nReplaces old-lint.\n',
};

layer(NodeServices.layer)('the mention, retired-name and repository-name Checks', (it) => {
  it.effect('report the names outside their places, a consumption point that ends in a slash covering its folder', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: NAME_ENTRIES,
          names: NAMES,
        },
        NAMED_REPOSITORY,
      );

      assert.deepStrictEqual(foundSubjects(report), ['mention: docs/guide.md names atlas', 'retired-name: docs/guide.md holds old-lint', 'repository-name: docs/guide.md']);
    });
  });

  it.effect('point their fixes at the configuration file that lists the places', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          checks: NAME_ENTRIES,
          names: NAMES,
        },
        NAMED_REPOSITORY,
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'mention',
          fix: "Move the project-specific text into projects/atlas/, or, where the file consumes the project (a dependency entry, an import, a command, the project's own workflow), list it with its reason in names.consumptionPoints of workspace-checks.config.json.",
          message: 'docs/guide.md:1 names the project "atlas" outside projects/atlas/.',
          subject: 'docs/guide.md names atlas',
        },
        {
          entry: 'retired-name',
          fix: 'Use the name that replaced it.',
          message: 'docs/guide.md:1 holds the retired name "old-lint".',
          subject: 'docs/guide.md holds old-lint',
        },
        {
          entry: 'repository-name',
          fix: 'Say "the repository", or list the file with its reason in names.repository.places of workspace-checks.config.json, so a rename stays a small change.',
          message: 'docs/guide.md:1 names the repository "forge" outside its listed places.',
          subject: 'docs/guide.md',
        },
      ]);
    });
  });

  it.effect("count no mention of the tool's own project in the names of the configuration and baseline files it reads", () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          ...PROJECTS_DESCRIPTION,
          baseline: 'checks/workspace-checks.baseline.json',
          checks: [
            {
              id: 'mention',
              use: 'mention',
            },
          ],
        },
        {
          'checks/workspace-checks.baseline.json': '{}\n',
          'docs/guide.md': 'Edit workspace-checks.config.json, then sync checks/workspace-checks.baseline.json.\n',
          'docs/kit.md': 'The places live in workspace-checks.config.json, which workspace-checks reads.\n',
          'package.json': {
            name: 'forge',
            workspaces: ['projects/*/packages/*'],
          },
          'projects/workspace-checks/README.md': '# workspace-checks\n',
        },
      );

      assert.deepStrictEqual(plainViolations(report), [
        {
          entry: 'mention',
          fix: "Move the project-specific text into projects/workspace-checks/, or, where the file consumes the project (a dependency entry, an import, a command, the project's own workflow), list it with its reason in names.consumptionPoints of workspace-checks.config.json.",
          message: 'docs/kit.md:1 names the project "workspace-checks" outside projects/workspace-checks/.',
          subject: 'docs/kit.md names workspace-checks',
        },
      ]);
    });
  });

  it.effect('report nothing in a repository without projects, name lists or a repository name', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: NAME_ENTRIES,
          layout: {
            shared: ['packages/*'],
          },
        },
        NAMED_REPOSITORY,
      );

      assert.deepStrictEqual(plainViolations(report), []);
    });
  });
});
