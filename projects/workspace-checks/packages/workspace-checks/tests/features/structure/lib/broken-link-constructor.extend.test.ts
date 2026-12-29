import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigLoosened } from '@microeinhundert/kit-foundation';
import { Effect } from 'effect';

import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { runConfig } from '#src/features/testing/lib/test-runs.ts';
import { builtInRun, foundSubjects } from '#tests/helpers/built-in-runs.ts';

/**
 * A repository whose README links a missing guide, with a vendored skill and a folder of generated notes that link
 * missing files too.
 */
const LINKED = {
  'generated/notes.md': '[gone](missing.md)\n',
  'package.json': {
    name: 'root',
    workspaces: [],
  },
  'README.md': '# The repository\n\nSee [the guide](docs/guide.md).\n',
  'skills.lock': {
    skills: {
      'grill-me': {},
    },
  },
  'skills/grill-me/SKILL.md': '[gone](missing.md)\n',
};

layer(NodeServices.layer)('the broken-link Check across folders', (it) => {
  it.effect('refuses a skip of the extending file that lies in a folder the central skip, from another folder, does not cover', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        ...LINKED,
        'config/central.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['./x'],
              },
              use: 'broken-link',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['./x/y'],
              },
              use: 'broken-link',
            },
          ],
          extend: './config/central.json',
        },
      });

      const failure = yield* Effect.flip(runConfig(root));

      assert.instanceOf(failure, ConfigLoosened);
      assert.include(failure.message, 'Check links skips ./x/y, which the extended entry checks');
    });
  });

  it.effect('accepts a skip of the extending file that lies inside the folder the central skip names from another folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        ...LINKED,
        'config/central.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['./x'],
              },
              use: 'broken-link',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['./config/x/y'],
              },
              use: 'broken-link',
            },
          ],
          extend: './config/central.json',
        },
      });

      const report = yield* runConfig(root);

      assert.strictEqual(foundSubjects(report).length, 3);
    });
  });

  it.effect('refuses a skills lock of the extending file that resolves to another file than the central one', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        ...LINKED,
        'config/central.json': {
          checks: [
            {
              id: 'links',
              options: {
                skillsLock: {
                  file: './skills.lock',
                  folder: './skills',
                },
              },
              use: 'broken-link',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skillsLock: {
                  file: './skills.lock',
                  folder: './skills',
                },
              },
              use: 'broken-link',
            },
          ],
          extend: './config/central.json',
        },
      });

      const failure = yield* Effect.flip(runConfig(root));

      assert.instanceOf(failure, ConfigLoosened);
      assert.include(failure.message, 'skips the skills of ./skills.lock, which the extended entry checks');
    });
  });

  it.effect('skips the whole repository for a skip that resolves to the repository root', () => {
    return Effect.gen(function* () {
      const report = yield* builtInRun(
        {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['./'],
              },
              use: 'broken-link',
            },
          ],
        },
        LINKED,
      );

      assert.deepStrictEqual(foundSubjects(report), []);
    });
  });

  it.effect('refuses an extending entry that leaves out an ending or an address of the extended one', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        ...LINKED,
        'config/central.json': {
          checks: [
            {
              id: 'links',
              options: {
                extensions: ['.md', '.mdx'],
                repositoryUrls: ['https://github.com/acme/shop/blob/main'],
              },
              use: 'broken-link',
            },
          ],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              use: 'broken-link',
            },
          ],
          extend: './config/central.json',
        },
      });

      const failure = yield* Effect.flip(runConfig(root));

      assert.instanceOf(failure, ConfigLoosened);
      assert.include(failure.message, 'leaves out the links of .mdx files');
      assert.include(failure.message, 'leaves out the links below https://github.com/acme/shop/blob/main');
    });
  });
});
